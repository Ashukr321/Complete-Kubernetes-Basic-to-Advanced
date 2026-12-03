# Interview Questions: EKS and Production Kubernetes

AWS EKS पर production में Kubernetes चलाने के interview questions: IAM, networking, storage, scaling, security और cost।

## Beginner

### Q1. Managed और self-managed Kubernetes cluster में क्या फ़र्क है?

- Self-managed (kubeadm, kops): control plane (API server, etcd, scheduler) आप खुद चलाते हो, patch करते हो, etcd का backup और HA खुद संभालते हो।
- Managed (EKS, GKE, AKS): provider control plane चलाता और upgrade करता है, multiple AZs में। आप workloads (और आमतौर पर worker nodes) manage करते हो।
- Managed थोड़ा महँगा पड़ता है (EKS control plane लगभग $0.10/hour per cluster), लेकिन operations का बहुत काम बचता है।
- Self-managed में flags और versions पर full control मिलता है, जिसकी ज़रूरत कम ही पड़ती है।

### Q2. EKS vs ECS vs AKS vs GKE?

| Service | Orchestrator | Notes |
|---------|-------------|-------|
| EKS | AWS पर Kubernetes | Portable manifests, बड़ा ecosystem, सीखना ज़्यादा |
| ECS | AWS-proprietary | Simple, AWS से tightly integrated, portable नहीं |
| AKS | Azure पर Kubernetes | Free control plane tier, AD integration अच्छा |
| GKE | Google Cloud पर Kubernetes | सबसे mature, Autopilot mode |

- Portability और ecosystem (Helm, operators, GitOps) चाहिए तो Kubernetes (EKS/AKS/GKE) लो।
- Team छोटी है और पूरी AWS पर है तो ECS (अक्सर Fargate के साथ) लो।

### Q3. EKS control plane, managed node groups, self-managed nodes और Fargate समझाओ।

- Control plane: AWS manage करता है, AWS के अपने VPC में। आपको सिर्फ़ endpoint (public और/या private) मिलता है।
- Managed node groups: EC2 Auto Scaling groups जो AWS आपके लिए provision और upgrade करता है (AMI updates, upgrade पर drain)।
- Self-managed nodes: आपके अपने EC2/ASG, AMI और bootstrap पर full control, लेकिन patching आपकी ज़िम्मेदारी।
- Fargate: serverless, हर Pod के लिए एक micro-VM। Nodes manage नहीं करने, लेकिन DaemonSet, GPU, privileged Pods और EBS volumes नहीं चलते (सिर्फ़ EFS)।
- EKS Auto Mode नया option है जिसमें AWS node provisioning और core add-ons भी manage करता है।

### Q4. EKS cluster से `kubectl` कैसे connect करते हो?

```bash
aws eks update-kubeconfig --region ap-south-1 --name my-cluster
kubectl config current-context
kubectl get nodes
```

- यह `~/.kube/config` में एक context लिखता है जो authentication के लिए `aws eks get-token` इस्तेमाल करता है।
- आपकी IAM identity cluster में authorized होनी चाहिए: EKS access entries (मौजूदा तरीका) या पुराने `aws-auth` ConfigMap से।
- Cluster बनाने वाले को admin अपने-आप मिल जाता है।

### Q5. Namespaces क्या हैं और production में क्यों इस्तेमाल करते हैं?

- Namespaces cluster को logically बाँटते हैं (per team, app या environment: `dev`, `staging`, `prod`)।
- ये names, RBAC, ResourceQuotas, LimitRanges और NetworkPolicies को scope करते हैं।
- ये hard security boundary नहीं हैं। अलग namespaces के Pods तब भी बात कर सकते हैं जब तक NetworkPolicy block न करे।
- Production में apps को `default` या `kube-system` में deploy मत करो।

### Q6. EKS पर `type: LoadBalancer` Service बनाने पर क्या होता है?

- Cloud controller (या AWS Load Balancer Controller) एक AWS load balancer provision करता है। Default में Classic LB बनता है। AWS Load Balancer Controller और annotations के साथ NLB बनता है।
- Traffic LB -> node (NodePort) -> Pod जाता है, या `nlb-target-type: ip` के साथ LB -> Pod IP सीधे।
- LB का DNS name `EXTERNAL-IP` में दिखता है।
- AWS Load Balancer Controller जिन Ingress objects को handle करता है वे ALB (L7) बनाते हैं, जो तब सस्ता पड़ता है जब बहुत सारी apps एक share करें।

```yaml
metadata:
  annotations:
    service.beta.kubernetes.io/aws-load-balancer-type: external
    service.beta.kubernetes.io/aws-load-balancer-nlb-target-type: ip
spec:
  type: LoadBalancer
```

## Intermediate

### Q7. EKS को कौन से IAM roles चाहिए?

- Cluster role: EKS control plane assume करता है (policy `AmazonEKSClusterPolicy`), ENIs, security groups वगैरह manage करने के लिए।
- Node role: worker nodes से attach होता है (`AmazonEKSWorkerNodePolicy`, `AmazonEKS_CNI_Policy`, `AmazonEC2ContainerRegistryReadOnly`) ताकि kubelet cluster join करे, CNI ENIs manage करे और nodes ECR से images pull करें।
- Pod-level roles: AWS APIs call करने वाली apps के लिए IRSA या Pod Identity (अगला question)।
- Application permissions कभी node role को मत दो, क्योंकि उस node का हर Pod वह inherit कर लेगा।

### Q8. IRSA vs EKS Pod Identity?

दोनों Pod को अपना IAM role देते हैं, static keys के बिना।

| | IRSA | Pod Identity |
|---|------|--------------|
| Mechanism | OIDC provider + projected service account token + `sts:AssumeRoleWithWebIdentity` | EKS Pod Identity Agent (DaemonSet) + `CreatePodIdentityAssociation` |
| Setup | हर cluster का OIDC provider, हर role/SA की trust policy | एक trust principal `pods.eks.amazonaws.com`, role clusters में reusable |
| Annotation | ServiceAccount पर `eks.amazonaws.com/role-arn` | कोई नहीं, association EKS API से बनता है |
| कहाँ | EC2, Fargate और self-managed clusters | EC2 nodes (Fargate नहीं) |

- Pod Identity ज़्यादा simple है और नए setups के लिए recommended है। IRSA अभी भी widely इस्तेमाल होता है और काम करता है।
- दोनों में SDKs inject किए गए token से credentials अपने-आप उठा लेते हैं।

### Q9. EKS के लिए VPC और subnets क्यों matter करते हैं?

- कम से कम दो AZs इस्तेमाल करो, nodes के लिए private subnets और internet-facing load balancers के लिए public subnets।
- VPC CNI Pods को real VPC IPs देता है, इसलिए छोटे subnets में IPs खत्म हो सकते हैं। बड़े CIDRs plan करो, या prefix delegation या custom networking (secondary CIDR) इस्तेमाल करो।
- Subnet tags से load balancer controller subnets ढूँढता है: `kubernetes.io/role/elb` (public) और `kubernetes.io/role/internal-elb` (private)।
- Private nodes को images pull करने और AWS call करने के लिए NAT gateway या VPC endpoints (ECR, S3, STS) चाहिए।
- API endpoint public, private या दोनों हो सकता है। Public access को CIDRs से restrict करो।

### Q10. EKS पर EBS vs EFS, और CSI drivers क्या हैं?

| | EBS | EFS |
|---|-----|-----|
| Type | Block storage | Shared NFS file system |
| Access mode | `ReadWriteOnce` (एक node) | `ReadWriteMany` |
| AZ | एक AZ से बँधा | Multi-AZ |
| Use | Databases, single-Pod state | Shared content, CMS uploads |

- CSI (Container Storage Interface) drivers Kubernetes को storage provision और attach करने देते हैं। EKS पर `aws-ebs-csi-driver` और `aws-efs-csi-driver` add-ons install करते हो, IAM permissions IRSA/Pod Identity से।
- Dynamic provisioning के लिए StorageClass में `volumeBindingMode: WaitForFirstConsumer` रखो, ताकि EBS volume Pod के same AZ में बने।
- आम problem: Pod दूसरे AZ में reschedule हो गया और अपना EBS volume mount नहीं कर पाता।

### Q11. EKS में RBAC और cluster access कैसे काम करता है?

- Authentication AWS IAM से होता है (आप कौन हो)। Cluster के अंदर authorization Kubernetes RBAC से (आप क्या कर सकते हो)।
- IAM roles/users को Kubernetes groups से EKS access entries (या legacy `aws-auth` ConfigMap) से map करो, फिर RBAC से bind करो।
- Core objects: Role/ClusterRole (permissions) और RoleBinding/ClusterRoleBinding (किसको मिलेंगी)।
- Least privilege follow करो, developers को namespace-scoped roles दो, और humans के लिए `cluster-admin` avoid करो।
- Check करो: `kubectl auth can-i create deployments -n prod --as dev-user`।

```yaml
kind: RoleBinding
metadata: { name: dev-edit, namespace: dev }
subjects: [{ kind: Group, name: developers }]
roleRef: { kind: ClusterRole, name: edit, apiGroup: rbac.authorization.k8s.io }
```

### Q12. HPA कैसे काम करता है? इसे क्या चाहिए?

- Horizontal Pod Autoscaler metrics के आधार पर Deployment के replicas scale करता है, default में metrics-server से CPU/memory utilization।
- Formula: `desired = ceil(current * currentMetric / targetMetric)`।
- Pods में `resources.requests` define होने चाहिए, क्योंकि utilization request का percentage होता है।
- Custom/external metrics (जैसे SQS queue length) के लिए adapter या KEDA चाहिए।
- HPA Pods बढ़ाता है, लेकिन किसी node पर जगह नहीं तो Pods `Pending` हो जाते हैं, इसलिए node autoscaling भी चाहिए (अगला question)।

```bash
kubectl autoscale deployment web --cpu-percent=60 --min=2 --max=10
```

### Q13. Cluster Autoscaler vs Karpenter?

- Cluster Autoscaler: जब Pods unschedulable हों या nodes underused हों, तो existing Auto Scaling groups/node groups को up या down करता है। हर node group के instance types तक limited है और slow है।
- Karpenter: pending Pods को देखता है और सीधे best-fit EC2 instances (कोई भी type, Spot या on-demand) लगभग एक मिनट में launch करता है, और underused nodes को consolidate या remove करता है।
- Karpenter `NodePool` और `EC2NodeClass` resources से configure होता है और EKS पर speed और cost के लिए अक्सर prefer किया जाता है।
- दोनों को सही Pod requests चाहिए। Consolidation के समय apps को बचाने के लिए PodDisruptionBudgets इस्तेमाल करो।

### Q14. Production में safe rolling deployments कैसे करते हो?

- Deployment की default strategy `RollingUpdate` है, `maxSurge` और `maxUnavailable` के साथ।
- Readiness probe लगाओ ताकि traffic सिर्फ़ ready Pods को जाए, और restarts के लिए liveness probe।
- PodDisruptionBudget और `minReadySeconds` इस्तेमाल करो, और `topologySpreadConstraints` से Pods को AZs में फैलाओ।
- Rollback: `kubectl rollout undo deployment/web`। देखने के लिए: `kubectl rollout status`।
- ज़्यादा control के लिए blue/green या canary (Argo Rollouts, Flagger, या weighted ALB target groups) और GitOps (Argo CD/Flux)।

```yaml
strategy:
  type: RollingUpdate
  rollingUpdate: { maxSurge: 25%, maxUnavailable: 0 }
```

## Advanced / Scenario-based

### Q15. EKS में Secrets को securely कैसे manage करते हो?

- Kubernetes Secret सिर्फ़ base64 encoded होता है। RBAC read access वाला या etcd access वाला कोई भी इसे पढ़ सकता है।
- Cluster पर KMS key से Secrets का envelope encryption enable करो।
- बेहतर: source of truth AWS Secrets Manager या SSM Parameter Store में रखो और Secrets Store CSI Driver (AWS provider के साथ) या External Secrets Operator से sync करो, access IRSA/Pod Identity से।
- `secrets` पर RBAC restrict करो, secrets Git में commit मत करो (GitOps चाहिए तो Sealed Secrets या SOPS)।
- Environment variables की जगह files की तरह mount करना prefer करो, और regularly rotate करो।

### Q16. Production में क्या monitor और log करते हो? Observability basics?

- Metrics: metrics-server (HPA/`kubectl top` के लिए), Prometheus + Grafana (या Amazon Managed Prometheus/Grafana), CloudWatch Container Insights।
- Logs: stdout/stderr को Fluent Bit (DaemonSet) से CloudWatch, OpenSearch या Loki में भेजो।
- Traces: OpenTelemetry के साथ X-Ray या Jaeger।
- Control plane logs (api, audit, authenticator) per cluster enable होते हैं और CloudWatch में जाते हैं।
- Alert इन पर लगाओ: Pod restarts और `CrashLoopBackOff`, Pending Pods, node NotReady, CPU/memory saturation, error rate और latency (SLOs)।
- Quick checks: `kubectl get events --sort-by=.lastTimestamp`, `kubectl logs --previous`, `kubectl describe`।

### Q17. EKS पर cost कैसे control करते हो?

- Right-size: सही requests और limits set करो, और VPA recommendations या Kubecost जैसे tools इस्तेमाल करो।
- Autoscale: Pods के लिए HPA, nodes के लिए Karpenter या Cluster Autoscaler, और dev/staging रात को scale down करो।
- Stateless, fault-tolerant workloads के लिए Spot instances (PDBs और multiple instance types के साथ), और baseline के लिए Savings Plans या Reserved Instances।
- जहाँ images support करें वहाँ Graviton (ARM) nodes लो।
- NAT/data-transfer cost कम करो (VPC endpoints, same-AZ traffic) और Ingress से एक ALB कई apps में share करो।
- Unused EBS volumes, load balancers और पुराने clusters साफ़ करो। Cost allocation tags इस्तेमाल करो।

### Q18. Scenario: आपकी `LoadBalancer` Service का `EXTERNAL-IP` `<pending>` ही रहता है। क्यों?

इस order में check करो:
1. `kubectl describe svc <name>` और Events पढ़ो। आमतौर पर error वहीं लिखा होता है।
2. Subnets में `kubernetes.io/role/elb` (या `internal-elb`) tag missing है, या उनमें free IPs नहीं बचे।
3. AWS Load Balancer Controller install नहीं है या उसकी IAM permissions ग़लत हैं (उसके Pod logs देखो)।
4. `type: LoadBalancer` ऐसे cluster पर है जिसमें cloud controller नहीं है, जैसे kind या minikube। वहाँ `minikube tunnel` या MetalLB इस्तेमाल करो।
5. AWS limits: Elastic IP या load balancer quota पूरा हो गया, या security group limits।
6. ग़लत annotations (जैसे public subnet में internal scheme)।
- LB बन गया लेकिन targets unhealthy हैं, तो node security groups, health check path और Pods की readiness check करो।

### Q19. Scenario: Pod S3 call करते समय `AccessDenied` देता है, लेकिन आपके laptop पर चल जाता है। Debug कैसे करोगे?

- Laptop पर आपके personal credentials इस्तेमाल होते हैं। Cluster में Pod अपने ServiceAccount role से चलता है, या node role पर fall back करता है, जिसमें शायद S3 access नहीं है।
- Check करो कि Pod सही ServiceAccount इस्तेमाल कर रहा है: `kubectl get pod -o yaml | grep serviceAccount`।
- IRSA: `eks.amazonaws.com/role-arn` annotation, OIDC provider और role trust policy verify करो (`sub` को `system:serviceaccount:<ns>:<sa>` से match करना चाहिए)। Pod Identity: `aws eks list-pod-identity-associations` से association check करो।
- Confirm करो कि injected env vars (`AWS_ROLE_ARN`, `AWS_WEB_IDENTITY_TOKEN_FILE`) मौजूद हैं, और SDK इतना नया है कि उन्हें support करे।
- Pod के अंदर `aws sts get-caller-identity` चलाओ, ताकि दिखे कि असल में कौन सी identity इस्तेमाल हो रही है।
- फिर role की policy और कोई भी bucket policy या KMS key policy check करो।
- Annotation या association बदलने के बाद Pods restart करो।
