# Interview Questions: EKS and Production Kubernetes

Interview questions on running Kubernetes on AWS EKS in production: IAM, networking, storage, scaling, security and cost.

## Beginner

### Q1. What is the difference between a managed and a self-managed Kubernetes cluster?

- Self-managed (kubeadm, kops): you run the control plane (API server, etcd, scheduler), patch it, back up etcd and handle HA yourself.
- Managed (EKS, GKE, AKS): the provider runs and upgrades the control plane across multiple AZs. You manage workloads (and usually the worker nodes).
- Managed costs a little more (EKS control plane is about $0.10/hour per cluster), but saves a lot of operations work.
- Self-managed gives full control over flags and versions, which is rarely needed.

### Q2. EKS vs ECS vs AKS vs GKE?

| Service | Orchestrator | Notes |
|---------|-------------|-------|
| EKS | Kubernetes on AWS | Portable manifests, big ecosystem, more to learn |
| ECS | AWS-proprietary | Simpler, tightly AWS-integrated, not portable |
| AKS | Kubernetes on Azure | Free control plane tier, good AD integration |
| GKE | Kubernetes on Google Cloud | Most mature, Autopilot mode |

- Pick Kubernetes (EKS/AKS/GKE) for portability and ecosystem (Helm, operators, GitOps).
- Pick ECS (often with Fargate) if the team is small and fully on AWS.

### Q3. Explain the EKS control plane, managed node groups, self-managed nodes and Fargate.

- Control plane: managed by AWS, in an AWS-owned VPC. You only get the endpoint (public and/or private).
- Managed node groups: EC2 Auto Scaling groups that AWS provisions and upgrades for you (AMI updates, drain on upgrade).
- Self-managed nodes: your own EC2/ASG, full control over AMI and bootstrap, but you patch them.
- Fargate: serverless, one micro-VM per Pod. There are no nodes to manage, but there is no DaemonSet, no GPU, no privileged Pods and no EBS volumes (EFS only).
- EKS Auto Mode is a newer option where AWS also manages node provisioning and core add-ons.

### Q4. How do you connect `kubectl` to an EKS cluster?

```bash
aws eks update-kubeconfig --region ap-south-1 --name my-cluster
kubectl config current-context
kubectl get nodes
```

- This writes a context into `~/.kube/config` that uses `aws eks get-token` for authentication.
- Your IAM identity must be authorized in the cluster: via EKS access entries (current way) or the older `aws-auth` ConfigMap.
- The creator of the cluster gets admin automatically.

### Q5. What are Namespaces and why use them in production?

- Namespaces logically split a cluster (per team, app or environment: `dev`, `staging`, `prod`).
- They scope names, RBAC, ResourceQuotas, LimitRanges and NetworkPolicies.
- They are not a hard security boundary. Pods in different namespaces can still talk unless a NetworkPolicy blocks them.
- Never deploy apps into `default` or `kube-system` in production.

### Q6. What happens when you create a `type: LoadBalancer` Service on EKS?

- The cloud controller (or the AWS Load Balancer Controller) provisions an AWS load balancer. By default it is a Classic LB. With the AWS Load Balancer Controller and annotations it is an NLB.
- Traffic goes LB -> node (NodePort) -> Pod, or LB -> Pod IP directly with `nlb-target-type: ip`.
- The DNS name of the LB appears in `EXTERNAL-IP`.
- Ingress objects handled by the AWS Load Balancer Controller create an ALB (L7), which is cheaper when many apps share one.

```yaml
metadata:
  annotations:
    service.beta.kubernetes.io/aws-load-balancer-type: external
    service.beta.kubernetes.io/aws-load-balancer-nlb-target-type: ip
spec:
  type: LoadBalancer
```

## Intermediate

### Q7. Which IAM roles does EKS need?

- Cluster role: assumed by the EKS control plane (policy `AmazonEKSClusterPolicy`) to manage ENIs, security groups and so on.
- Node role: attached to worker nodes (`AmazonEKSWorkerNodePolicy`, `AmazonEKS_CNI_Policy`, `AmazonEC2ContainerRegistryReadOnly`) so kubelet can join the cluster, the CNI can manage ENIs and nodes can pull images from ECR.
- Pod-level roles: IRSA or Pod Identity (next question) for apps that call AWS APIs.
- Never give application permissions to the node role, because every Pod on the node would inherit them.

### Q8. IRSA vs EKS Pod Identity?

Both give a Pod its own IAM role, with no static keys.

| | IRSA | Pod Identity |
|---|------|--------------|
| Mechanism | OIDC provider + projected service account token + `sts:AssumeRoleWithWebIdentity` | EKS Pod Identity Agent (DaemonSet) + `CreatePodIdentityAssociation` |
| Setup | OIDC provider per cluster, trust policy per role/SA | One trust principal `pods.eks.amazonaws.com`, role reusable across clusters |
| Annotation | `eks.amazonaws.com/role-arn` on ServiceAccount | None, association is made via the EKS API |
| Where | EC2, Fargate, and self-managed clusters | EC2 nodes (not Fargate) |

- Pod Identity is simpler and is the recommended approach for new setups. IRSA is still widely used and still works.
- In both cases, SDKs pick up credentials automatically from the injected token.

### Q9. How do VPC and subnets matter for EKS?

- Use at least two AZs, with private subnets for nodes and public subnets for internet-facing load balancers.
- The VPC CNI assigns real VPC IPs to Pods, so small subnets can run out of IPs. Plan large CIDRs, or use prefix delegation or custom networking (secondary CIDR).
- Subnet tags let the load balancer controller find subnets: `kubernetes.io/role/elb` (public) and `kubernetes.io/role/internal-elb` (private).
- Private nodes need a NAT gateway or VPC endpoints (ECR, S3, STS) to pull images and call AWS.
- The API endpoint can be public, private or both. Restrict public access with CIDRs.

### Q10. EBS vs EFS on EKS, and what are CSI drivers?

| | EBS | EFS |
|---|-----|-----|
| Type | Block storage | Shared NFS file system |
| Access mode | `ReadWriteOnce` (one node) | `ReadWriteMany` |
| AZ | Tied to one AZ | Multi-AZ |
| Use | Databases, single-Pod state | Shared content, CMS uploads |

- CSI (Container Storage Interface) drivers let Kubernetes provision and attach storage. On EKS you install the `aws-ebs-csi-driver` and `aws-efs-csi-driver` add-ons, with IAM permissions via IRSA/Pod Identity.
- Use a StorageClass for dynamic provisioning with `volumeBindingMode: WaitForFirstConsumer`, so the EBS volume is created in the same AZ as the Pod.
- A common problem: a Pod is rescheduled to another AZ and cannot mount its EBS volume.

### Q11. How do RBAC and cluster access work in EKS?

- Authentication is AWS IAM (who are you). Authorization inside the cluster is Kubernetes RBAC (what can you do).
- Map IAM roles/users to Kubernetes groups with EKS access entries (or the legacy `aws-auth` ConfigMap), then bind them with RBAC.
- Core objects: Role/ClusterRole (permissions) and RoleBinding/ClusterRoleBinding (who gets them).
- Follow least privilege, give developers namespace-scoped roles, and avoid `cluster-admin` for humans.
- Check with `kubectl auth can-i create deployments -n prod --as dev-user`.

```yaml
kind: RoleBinding
metadata: { name: dev-edit, namespace: dev }
subjects: [{ kind: Group, name: developers }]
roleRef: { kind: ClusterRole, name: edit, apiGroup: rbac.authorization.k8s.io }
```

### Q12. How does HPA work? What does it need?

- The Horizontal Pod Autoscaler scales replicas of a Deployment based on metrics, by default CPU/memory utilization from metrics-server.
- Formula: `desired = ceil(current * currentMetric / targetMetric)`.
- Pods must define `resources.requests`, since utilization is a percentage of the request.
- Custom/external metrics (e.g. SQS queue length) need an adapter, or KEDA.
- HPA adds Pods, but if no node has room, the Pods go `Pending`, so you also need node autoscaling (next question).

```bash
kubectl autoscale deployment web --cpu-percent=60 --min=2 --max=10
```

### Q13. Cluster Autoscaler vs Karpenter?

- Cluster Autoscaler: scales existing Auto Scaling groups/node groups up or down when Pods are unschedulable or nodes are underused. It is limited to the instance types in each node group and is slower.
- Karpenter: watches pending Pods and directly launches the best-fit EC2 instances (any type, Spot or on-demand) in about a minute, and consolidates or removes underused nodes.
- Karpenter is configured with `NodePool` and `EC2NodeClass` resources and is commonly preferred on EKS for speed and cost.
- Both need correct Pod requests. Use PodDisruptionBudgets to protect apps during consolidation.

### Q14. How do you do safe rolling deployments in production?

- The Deployment default strategy is `RollingUpdate` with `maxSurge` and `maxUnavailable`.
- Set a readiness probe, so traffic goes only to ready Pods, and a liveness probe for restarts.
- Use a PodDisruptionBudget and `minReadySeconds`, and spread Pods across AZs with `topologySpreadConstraints`.
- Rollback: `kubectl rollout undo deployment/web`. Watch: `kubectl rollout status`.
- For more control use blue/green or canary (Argo Rollouts, Flagger, or weighted ALB target groups) and GitOps (Argo CD/Flux).

```yaml
strategy:
  type: RollingUpdate
  rollingUpdate: { maxSurge: 25%, maxUnavailable: 0 }
```

## Advanced / Scenario-based

### Q15. How do you manage Secrets securely in EKS?

- A Kubernetes Secret is only base64 encoded. Anyone with RBAC read access, or with etcd access, can read it.
- Enable envelope encryption of Secrets with a KMS key on the cluster.
- Better: keep the source of truth in AWS Secrets Manager or SSM Parameter Store and sync it in via the Secrets Store CSI Driver (with the AWS provider) or External Secrets Operator, with access through IRSA/Pod Identity.
- Restrict RBAC on `secrets`, don't commit secrets to Git (use Sealed Secrets or SOPS if you need GitOps).
- Prefer mounting as files over environment variables, and rotate regularly.

### Q16. What do you monitor and log in production? Observability basics?

- Metrics: metrics-server (for HPA/`kubectl top`), Prometheus + Grafana (or Amazon Managed Prometheus/Grafana), CloudWatch Container Insights.
- Logs: ship stdout/stderr with Fluent Bit (DaemonSet) to CloudWatch, OpenSearch or Loki.
- Traces: OpenTelemetry with X-Ray or Jaeger.
- Control plane logs (api, audit, authenticator) are enabled per cluster and go to CloudWatch.
- Alert on: Pod restarts and `CrashLoopBackOff`, Pending Pods, node NotReady, CPU/memory saturation, error rate and latency (SLOs).
- Quick checks: `kubectl get events --sort-by=.lastTimestamp`, `kubectl logs --previous`, `kubectl describe`.

### Q17. How do you control cost on EKS?

- Right-size: set accurate requests and limits, and use VPA recommendations or tools such as Kubecost.
- Autoscale: HPA for Pods, Karpenter or Cluster Autoscaler for nodes, and scale dev/staging down at night.
- Use Spot instances for stateless, fault-tolerant workloads (with PDBs and multiple instance types), and Savings Plans or Reserved Instances for the baseline.
- Choose Graviton (ARM) nodes where images support it.
- Reduce NAT/data-transfer cost (VPC endpoints, same-AZ traffic) and share one ALB across many apps via Ingress.
- Clean up unused EBS volumes, load balancers and old clusters. Use cost allocation tags.

### Q18. Scenario: Your `LoadBalancer` Service stays `<pending>` for `EXTERNAL-IP`. Why?

Check in this order:
1. `kubectl describe svc <name>` and read the Events. They usually state the error.
2. Subnets are missing the `kubernetes.io/role/elb` (or `internal-elb`) tag, or no free IPs are left in them.
3. The AWS Load Balancer Controller is not installed or its IAM permissions are wrong (check its Pod logs).
4. The Service has `type: LoadBalancer` on a cluster with no cloud controller, as on kind or minikube. Use `minikube tunnel` or MetalLB there.
5. AWS limits: Elastic IP or load balancer quota reached, or security group limits.
6. Wrong annotations (for example internal scheme in a public subnet).
- Once the LB exists but targets are unhealthy, check the node security groups, the health check path and the readiness of Pods.

### Q19. Scenario: A Pod gets `AccessDenied` when calling S3, but works on your laptop. How do you debug?

- Laptop uses your personal credentials. In the cluster the Pod uses its ServiceAccount role, or falls back to the node role, which probably lacks S3 access.
- Check that the Pod uses the right ServiceAccount: `kubectl get pod -o yaml | grep serviceAccount`.
- IRSA: verify the `eks.amazonaws.com/role-arn` annotation, the OIDC provider and the role trust policy (`sub` must match `system:serviceaccount:<ns>:<sa>`). Pod Identity: check the association with `aws eks list-pod-identity-associations`.
- Confirm the injected env vars (`AWS_ROLE_ARN`, `AWS_WEB_IDENTITY_TOKEN_FILE`) exist, and that the SDK is recent enough to support them.
- Run `aws sts get-caller-identity` inside the Pod to see which identity is actually used.
- Then check the role's policy and any bucket policy or KMS key policy.
- Restart the Pods after changing the annotation or association.
