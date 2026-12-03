# Interview Questions: EKS and Production Kubernetes

AWS EKS par production me Kubernetes chalane ke interview questions: IAM, networking, storage, scaling, security aur cost.

## Beginner

### Q1. Managed aur self-managed Kubernetes cluster me kya difference hai?

- Self-managed (kubeadm, kops): control plane (API server, etcd, scheduler) aap khud chalate ho, patch karte ho, etcd ka backup aur HA khud sambhalte ho.
- Managed (EKS, GKE, AKS): provider control plane chalata aur upgrade karta hai, multiple AZs me. Aap workloads (aur usually worker nodes) manage karte ho.
- Managed thoda mehnga padta hai (EKS control plane lagbhag $0.10/hour per cluster), lekin operations ka bahut kaam bachta hai.
- Self-managed me flags aur versions par full control milta hai, jiski zarurat kam hi padti hai.

### Q2. EKS vs ECS vs AKS vs GKE?

| Service | Orchestrator | Notes |
|---------|-------------|-------|
| EKS | AWS par Kubernetes | Portable manifests, bada ecosystem, seekhna zyada |
| ECS | AWS-proprietary | Simple, AWS se tightly integrated, portable nahi |
| AKS | Azure par Kubernetes | Free control plane tier, AD integration achha |
| GKE | Google Cloud par Kubernetes | Sabse mature, Autopilot mode |

- Portability aur ecosystem (Helm, operators, GitOps) chahiye to Kubernetes (EKS/AKS/GKE) lo.
- Team chhoti hai aur poora AWS par hai to ECS (aksar Fargate ke saath) lo.

### Q3. EKS control plane, managed node groups, self-managed nodes aur Fargate samjhao.

- Control plane: AWS manage karta hai, AWS ke apne VPC me. Aapko sirf endpoint (public aur/ya private) milta hai.
- Managed node groups: EC2 Auto Scaling groups jo AWS aapke liye provision aur upgrade karta hai (AMI updates, upgrade par drain).
- Self-managed nodes: aapke apne EC2/ASG, AMI aur bootstrap par full control, lekin patching aapki zimmedari.
- Fargate: serverless, har Pod ke liye ek micro-VM. Nodes manage nahi karne, lekin DaemonSet, GPU, privileged Pods aur EBS volumes nahi chalte (sirf EFS).
- EKS Auto Mode naya option hai jisme AWS node provisioning aur core add-ons bhi manage karta hai.

### Q4. EKS cluster se `kubectl` kaise connect karte ho?

```bash
aws eks update-kubeconfig --region ap-south-1 --name my-cluster
kubectl config current-context
kubectl get nodes
```

- Ye `~/.kube/config` me ek context likhta hai jo authentication ke liye `aws eks get-token` use karta hai.
- Aapki IAM identity cluster me authorized honi chahiye: EKS access entries (current tareeka) ya purane `aws-auth` ConfigMap se.
- Cluster banane wale ko admin automatically mil jaata hai.

### Q5. Namespaces kya hain aur production me kyu use karte hain?

- Namespaces cluster ko logically baantte hain (per team, app ya environment: `dev`, `staging`, `prod`).
- Ye names, RBAC, ResourceQuotas, LimitRanges aur NetworkPolicies ko scope karte hain.
- Ye hard security boundary nahi hain. Alag namespaces ke Pods tab bhi baat kar sakte hain jab tak NetworkPolicy block na kare.
- Production me apps ko `default` ya `kube-system` me deploy mat karo.

### Q6. EKS par `type: LoadBalancer` Service banane par kya hota hai?

- Cloud controller (ya AWS Load Balancer Controller) ek AWS load balancer provision karta hai. Default me Classic LB banta hai. AWS Load Balancer Controller aur annotations ke saath NLB banta hai.
- Traffic LB -> node (NodePort) -> Pod jaata hai, ya `nlb-target-type: ip` ke saath LB -> Pod IP seedha.
- LB ka DNS name `EXTERNAL-IP` me dikhta hai.
- AWS Load Balancer Controller jin Ingress objects ko handle karta hai wo ALB (L7) banate hain, jo tab sasta padta hai jab bahut saari apps ek share karein.

```yaml
metadata:
  annotations:
    service.beta.kubernetes.io/aws-load-balancer-type: external
    service.beta.kubernetes.io/aws-load-balancer-nlb-target-type: ip
spec:
  type: LoadBalancer
```

## Intermediate

### Q7. EKS ko kaun se IAM roles chahiye?

- Cluster role: EKS control plane assume karta hai (policy `AmazonEKSClusterPolicy`), ENIs, security groups waghera manage karne ke liye.
- Node role: worker nodes se attach hota hai (`AmazonEKSWorkerNodePolicy`, `AmazonEKS_CNI_Policy`, `AmazonEC2ContainerRegistryReadOnly`) taaki kubelet cluster join kare, CNI ENIs manage kare aur nodes ECR se images pull karein.
- Pod-level roles: AWS APIs call karne wali apps ke liye IRSA ya Pod Identity (agla question).
- Application permissions kabhi node role ko mat do, kyunki us node ka har Pod wo inherit kar lega.

### Q8. IRSA vs EKS Pod Identity?

Dono Pod ko apna IAM role dete hain, static keys ke bina.

| | IRSA | Pod Identity |
|---|------|--------------|
| Mechanism | OIDC provider + projected service account token + `sts:AssumeRoleWithWebIdentity` | EKS Pod Identity Agent (DaemonSet) + `CreatePodIdentityAssociation` |
| Setup | Har cluster ka OIDC provider, har role/SA ki trust policy | Ek trust principal `pods.eks.amazonaws.com`, role clusters me reusable |
| Annotation | ServiceAccount par `eks.amazonaws.com/role-arn` | Koi nahi, association EKS API se banta hai |
| Kahan | EC2, Fargate aur self-managed clusters | EC2 nodes (Fargate nahi) |

- Pod Identity zyada simple hai aur naye setups ke liye recommended hai. IRSA abhi bhi widely use hota hai aur kaam karta hai.
- Dono me SDKs inject kiye gaye token se credentials automatically utha lete hain.

### Q9. EKS ke liye VPC aur subnets kyu matter karte hain?

- Kam se kam do AZs use karo, nodes ke liye private subnets aur internet-facing load balancers ke liye public subnets.
- VPC CNI Pods ko real VPC IPs deta hai, isliye chhote subnets me IPs khatam ho sakte hain. Bade CIDRs plan karo, ya prefix delegation ya custom networking (secondary CIDR) use karo.
- Subnet tags se load balancer controller subnets dhundhta hai: `kubernetes.io/role/elb` (public) aur `kubernetes.io/role/internal-elb` (private).
- Private nodes ko images pull karne aur AWS call karne ke liye NAT gateway ya VPC endpoints (ECR, S3, STS) chahiye.
- API endpoint public, private ya dono ho sakta hai. Public access ko CIDRs se restrict karo.

### Q10. EKS par EBS vs EFS, aur CSI drivers kya hain?

| | EBS | EFS |
|---|-----|-----|
| Type | Block storage | Shared NFS file system |
| Access mode | `ReadWriteOnce` (ek node) | `ReadWriteMany` |
| AZ | Ek AZ se bandha | Multi-AZ |
| Use | Databases, single-Pod state | Shared content, CMS uploads |

- CSI (Container Storage Interface) drivers Kubernetes ko storage provision aur attach karne dete hain. EKS par `aws-ebs-csi-driver` aur `aws-efs-csi-driver` add-ons install karte ho, IAM permissions IRSA/Pod Identity se.
- Dynamic provisioning ke liye StorageClass me `volumeBindingMode: WaitForFirstConsumer` rakho, taaki EBS volume Pod ke same AZ me bane.
- Common problem: Pod dusre AZ me reschedule ho gaya aur apna EBS volume mount nahi kar paata.

### Q11. EKS me RBAC aur cluster access kaise kaam karta hai?

- Authentication AWS IAM se hota hai (aap kaun ho). Cluster ke andar authorization Kubernetes RBAC se (aap kya kar sakte ho).
- IAM roles/users ko Kubernetes groups se EKS access entries (ya legacy `aws-auth` ConfigMap) se map karo, phir RBAC se bind karo.
- Core objects: Role/ClusterRole (permissions) aur RoleBinding/ClusterRoleBinding (kisko milengi).
- Least privilege follow karo, developers ko namespace-scoped roles do, aur humans ke liye `cluster-admin` avoid karo.
- Check karo: `kubectl auth can-i create deployments -n prod --as dev-user`.

```yaml
kind: RoleBinding
metadata: { name: dev-edit, namespace: dev }
subjects: [{ kind: Group, name: developers }]
roleRef: { kind: ClusterRole, name: edit, apiGroup: rbac.authorization.k8s.io }
```

### Q12. HPA kaise kaam karta hai? Isse kya chahiye?

- Horizontal Pod Autoscaler metrics ke basis par Deployment ke replicas scale karta hai, default me metrics-server se CPU/memory utilization.
- Formula: `desired = ceil(current * currentMetric / targetMetric)`.
- Pods me `resources.requests` define hone chahiye, kyunki utilization request ka percentage hota hai.
- Custom/external metrics (jaise SQS queue length) ke liye adapter ya KEDA chahiye.
- HPA Pods badhata hai, lekin kisi node par jagah nahi to Pods `Pending` ho jaate hain, isliye node autoscaling bhi chahiye (agla question).

```bash
kubectl autoscale deployment web --cpu-percent=60 --min=2 --max=10
```

### Q13. Cluster Autoscaler vs Karpenter?

- Cluster Autoscaler: jab Pods unschedulable hon ya nodes underused hon, to existing Auto Scaling groups/node groups ko up ya down karta hai. Har node group ke instance types tak limited hai aur slow hai.
- Karpenter: pending Pods ko dekhta hai aur seedha best-fit EC2 instances (koi bhi type, Spot ya on-demand) lagbhag ek minute me launch karta hai, aur underused nodes ko consolidate ya remove karta hai.
- Karpenter `NodePool` aur `EC2NodeClass` resources se configure hota hai aur EKS par speed aur cost ke liye aksar prefer kiya jaata hai.
- Dono ko sahi Pod requests chahiye. Consolidation ke time apps ko bachane ke liye PodDisruptionBudgets use karo.

### Q14. Production me safe rolling deployments kaise karte ho?

- Deployment ki default strategy `RollingUpdate` hai, `maxSurge` aur `maxUnavailable` ke saath.
- Readiness probe lagao taaki traffic sirf ready Pods ko jaye, aur restarts ke liye liveness probe.
- PodDisruptionBudget aur `minReadySeconds` use karo, aur `topologySpreadConstraints` se Pods ko AZs me failao.
- Rollback: `kubectl rollout undo deployment/web`. Dekhne ke liye: `kubectl rollout status`.
- Zyada control ke liye blue/green ya canary (Argo Rollouts, Flagger, ya weighted ALB target groups) aur GitOps (Argo CD/Flux).

```yaml
strategy:
  type: RollingUpdate
  rollingUpdate: { maxSurge: 25%, maxUnavailable: 0 }
```

## Advanced / Scenario-based

### Q15. EKS me Secrets ko securely kaise manage karte ho?

- Kubernetes Secret sirf base64 encoded hota hai. RBAC read access wala ya etcd access wala koi bhi ise padh sakta hai.
- Cluster par KMS key se Secrets ka envelope encryption enable karo.
- Better: source of truth AWS Secrets Manager ya SSM Parameter Store me rakho aur Secrets Store CSI Driver (AWS provider ke saath) ya External Secrets Operator se sync karo, access IRSA/Pod Identity se.
- `secrets` par RBAC restrict karo, secrets Git me commit mat karo (GitOps chahiye to Sealed Secrets ya SOPS).
- Environment variables ki jagah files ki tarah mount karna prefer karo, aur regularly rotate karo.

### Q16. Production me kya monitor aur log karte ho? Observability basics?

- Metrics: metrics-server (HPA/`kubectl top` ke liye), Prometheus + Grafana (ya Amazon Managed Prometheus/Grafana), CloudWatch Container Insights.
- Logs: stdout/stderr ko Fluent Bit (DaemonSet) se CloudWatch, OpenSearch ya Loki me bhejo.
- Traces: OpenTelemetry ke saath X-Ray ya Jaeger.
- Control plane logs (api, audit, authenticator) per cluster enable hote hain aur CloudWatch me jaate hain.
- Alert in par lagao: Pod restarts aur `CrashLoopBackOff`, Pending Pods, node NotReady, CPU/memory saturation, error rate aur latency (SLOs).
- Quick checks: `kubectl get events --sort-by=.lastTimestamp`, `kubectl logs --previous`, `kubectl describe`.

### Q17. EKS par cost kaise control karte ho?

- Right-size: sahi requests aur limits set karo, aur VPA recommendations ya Kubecost jaise tools use karo.
- Autoscale: Pods ke liye HPA, nodes ke liye Karpenter ya Cluster Autoscaler, aur dev/staging raat ko scale down karo.
- Stateless, fault-tolerant workloads ke liye Spot instances (PDBs aur multiple instance types ke saath), aur baseline ke liye Savings Plans ya Reserved Instances.
- Jahan images support karein wahan Graviton (ARM) nodes lo.
- NAT/data-transfer cost kam karo (VPC endpoints, same-AZ traffic) aur Ingress se ek ALB kai apps me share karo.
- Unused EBS volumes, load balancers aur purane clusters saaf karo. Cost allocation tags use karo.

### Q18. Scenario: Aapki `LoadBalancer` Service ka `EXTERNAL-IP` `<pending>` hi rehta hai. Kyu?

Is order me check karo:
1. `kubectl describe svc <name>` aur Events padho. Usually error wahin likha hota hai.
2. Subnets me `kubernetes.io/role/elb` (ya `internal-elb`) tag missing hai, ya unme free IPs nahi bache.
3. AWS Load Balancer Controller install nahi hai ya uski IAM permissions galat hain (uske Pod logs dekho).
4. `type: LoadBalancer` aise cluster par hai jisme cloud controller nahi hai, jaise kind ya minikube. Wahan `minikube tunnel` ya MetalLB use karo.
5. AWS limits: Elastic IP ya load balancer quota poora ho gaya, ya security group limits.
6. Galat annotations (jaise public subnet me internal scheme).
- LB ban gaya lekin targets unhealthy hain, to node security groups, health check path aur Pods ki readiness check karo.

### Q19. Scenario: Pod S3 call karte time `AccessDenied` deta hai, lekin aapke laptop par chal jaata hai. Debug kaise karoge?

- Laptop par aapke personal credentials use hote hain. Cluster me Pod apne ServiceAccount role se chalta hai, ya node role par fall back karta hai, jisme shayad S3 access nahi hai.
- Check karo ki Pod sahi ServiceAccount use kar raha hai: `kubectl get pod -o yaml | grep serviceAccount`.
- IRSA: `eks.amazonaws.com/role-arn` annotation, OIDC provider aur role trust policy verify karo (`sub` ko `system:serviceaccount:<ns>:<sa>` se match karna chahiye). Pod Identity: `aws eks list-pod-identity-associations` se association check karo.
- Confirm karo ki injected env vars (`AWS_ROLE_ARN`, `AWS_WEB_IDENTITY_TOKEN_FILE`) maujood hain, aur SDK itna naya hai ki unhe support kare.
- Pod ke andar `aws sts get-caller-identity` chalao, taaki dikhe ki asli me kaun si identity use ho rahi hai.
- Phir role ki policy aur koi bhi bucket policy ya KMS key policy check karo.
- Annotation ya association badalne ke baad Pods restart karo.
