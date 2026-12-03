# Interview Questions: When (Not) to Use Kubernetes

Senior interviewers rarely ask "what is a Pod?"; they ask "would you use Kubernetes here?". These scenario questions test judgment: every answer starts with a verdict, then the reasoning, trade-offs and concrete alternatives.

**Quick decision checklist**

| Signal | Lean Kubernetes | Lean simpler option |
| ------ | --------------- | ------------------- |
| Number of services | Dozens of services, many teams | 1 to 5 services, one team |
| Traffic pattern | Variable, needs autoscaling of many workloads | Steady or tiny, or fully event-driven |
| Team skills | Dedicated platform/SRE people or strong K8s skills | No K8s experience, no ops capacity |
| Portability | Multi-cloud, hybrid or on-prem is a real requirement | Happy on one cloud |
| Workload type | Mixed: APIs, workers, batch, GPU, operators | A single web app, a static site, or short functions |
| Compliance and isolation | Need fine-grained RBAC, NetworkPolicy, policy-as-code | Standard managed-service controls are enough |
| Time and budget | Platform investment is planned and funded | Hard deadline, small budget |
| State | Mostly stateless; data in managed services | Heavy stateful data you would have to babysit |

## Beginner

### Q1. When does Kubernetes make sense at all?

**It depends.** Choose it when the problem is orchestrating many containerized workloads, not just running one app.

- Many services and teams that need one consistent way to deploy, scale, roll back and observe.
- Need self-healing, rolling updates, autoscaling (HPA/Cluster Autoscaler/Karpenter) and bin-packing for cost.
- Need portability across clouds/on-prem, or an extensible API (CRDs, operators) to build a platform.
- If none of these is true, a simpler runtime almost always wins on cost and time.

### Q2. A 3-person startup has one monolith and about 200 users. Kubernetes or not?

**Don't use Kubernetes.**

- The team's scarce resource is time. A cluster adds networking, ingress, IAM, upgrades, monitoring and on-call that do not help find product-market fit.
- One container or process on a **managed PaaS** (Elastic Beanstalk, Heroku-style PaaS, Render, Fly.io), **ECS Fargate** (or ECS Express Mode), **Google Cloud Run**, **Azure Container Apps**, or even **one VM + Docker Compose** gives HTTPS, deploys and restarts with far less effort.
- Use a managed database (RDS/Cloud SQL) and a CI pipeline that builds an image and deploys it.
- Containerize anyway: a Docker image keeps the door open to move to Kubernetes later if the product and team grow.

### Q3. We have a static marketing website. Should it run on Kubernetes?

**Don't use Kubernetes.**

- Static files need no compute: host on **S3 + CloudFront**, Cloudflare Pages, **Vercel**, **Netlify**, or GitHub Pages.
- You get a global CDN, free/cheap TLS, instant rollbacks and zero servers to patch.
- Running nginx Pods behind a LoadBalancer on EKS costs more, adds failure modes and gives worse latency than a CDN.
- Only keep it in a cluster if the platform team mandates one deployment path and the cost is negligible; even then it is a policy choice, not a technical need.

### Q4. Is Docker Compose on a single VM enough? When do we outgrow it?

**It depends.** For one small team and a few containers, Compose on one VM is a perfectly good production setup.

- Fine when: a few services, brief downtime on deploy is acceptable, a single VM's capacity is enough, and you have backups plus a restart policy.
- Outgrown when: you need **zero-downtime rolling deploys**, more than one machine, automatic rescheduling when a host dies, autoscaling, or many teams deploying independently.
- Before jumping to Kubernetes, consider the middle steps: ECS Fargate, Cloud Run, or Nomad.
- Move to Kubernetes when the number of services/hosts makes hand-built scripts the bottleneck.

### Q5. "Our CTO wants Kubernetes because it is trendy." How do you answer?

**It depends.** Respond with questions and data, not a flat no.

- Ask what problem Kubernetes should solve: deploy speed, scaling, portability, cost, hiring? Write the requirements down.
- Compare options on total cost of ownership: people-time, cloud bill, learning curve, risk. Include the managed alternatives (ECS Fargate, Cloud Run).
- Propose a small, time-boxed proof of concept with success criteria instead of a big-bang commitment.
- If the requirements really need it, say yes and ask for a platform owner and training budget. If not, document why the simpler option wins and revisit when named triggers are hit (for example "more than 15 services" or "second cloud").

### Q6. The team has no Kubernetes skills and a hard 6-week deadline. What do you do?

**Don't use Kubernetes** for this deadline.

- Learning K8s, building CI/CD, ingress, secrets, observability and security baselines is months of work for a new team, and mistakes surface in production.
- Ship on what the team already knows or the most managed option: ECS Fargate, Cloud Run, Elastic Beanstalk, App Service, or a VM with Compose.
- Keep the app 12-factor and containerized so migration stays possible.
- Plan a later phase: train people, run a non-critical workload on EKS first, then migrate when the deadline pressure is gone.

## Intermediate

### Q7. We have 40 microservices owned by 8 teams and need consistent deploys and autoscaling. Verdict?

**Use Kubernetes.**

- This is the sweet spot: a uniform API (Deployments, Services, HPA, PodDisruptionBudgets) that every team uses the same way.
- Namespaces, ResourceQuotas, RBAC and NetworkPolicy give multi-tenant isolation; GitOps (Argo CD/Flux) gives auditable, repeatable deploys.
- Bin-packing many small services onto shared nodes is cheaper than 40 separate ECS services/VM groups sitting underused.
- Service meshes, Ingress/Gateway API and the operator ecosystem solve cross-cutting needs once.
- Caveat: you need a platform team (or a managed service like EKS/GKE/AKS) and golden-path templates, otherwise every team re-invents YAML.

### Q8. We have sporadic, event-driven jobs (S3 uploads, queue messages). Lambda or Kubernetes?

**It depends**, but the default is **serverless**.

- **Lambda** (or Cloud Run jobs, Azure Functions) fits short, bursty, unpredictable work: scale to zero, pay per invocation, no nodes to manage. Limits: 15-minute max duration, memory/package size caps, cold starts, vendor-specific triggers.
- **Kubernetes Jobs/CronJobs** fit long-running, heavy or custom-runtime batch work, especially if the cluster already exists.
- **KEDA** lets Kubernetes scale workers from queue depth (SQS, Kafka) down to zero, a good middle path when you already run K8s and want portability.
- Do not stand up a cluster just for a few event handlers.

### Q9. Should we run our production database on Kubernetes or use RDS?

**It depends**, but usually **use a managed database** (RDS/Aurora, Cloud SQL, Azure Database).

- Managed services give backups, point-in-time recovery, patching, failover and monitoring that you would otherwise build and operate yourself.
- Kubernetes can run stateful systems via **StatefulSets**, PersistentVolumes (EBS CSI) and mature **operators** (CloudNativePG, Percona, Strimzi for Kafka), but you own backups, upgrades, storage performance and failure recovery.
- Running databases on K8s makes sense for on-prem/air-gapped environments, multi-cloud portability, many small per-tenant databases, or when you need a database RDS does not offer.
- Rule of thumb: keep stateless apps on K8s, keep critical data in managed services unless you have the operational maturity.

### Q10. Our workload is small: two services, light traffic. EKS control plane plus nodes cost more than the app. What now?

**Don't use Kubernetes.**

- EKS charges about **$0.10 per hour (roughly $73/month) per cluster** for the control plane, before worker nodes, load balancers, NAT gateways and logging. A tiny app can cost less than that overhead.
- Need at least 2 nodes across AZs for availability, plus system add-ons (CoreDNS, CNI, ingress controller, metrics) that consume resources.
- **ECS Fargate** has no control plane fee and you pay only for task CPU/memory; **Cloud Run** and Lambda can scale to zero; a single VM is cheaper still.
- Revisit when service count and node utilization justify the fixed platform cost.

### Q11. We have a legacy Windows/.NET Framework application. Is Kubernetes a fit?

**Don't use Kubernetes** unless there is a strong reason to.

- Kubernetes supports **Windows worker nodes** and Windows containers, but control plane must be Linux, images are large, node choices are limited, and many features (privileged containers, some CNI/CSI options) are restricted or immature.
- .NET Framework (not .NET 6+) only runs on Windows containers; it cannot move to cheap Linux nodes.
- Practical options: lift-and-shift to EC2/Azure VMs, Elastic Beanstalk for Windows, Azure App Service, or ECS on Windows.
- The better long-term path is porting to modern **.NET (Core)**, which runs well in Linux containers on Kubernetes.

### Q12. We need to run workloads on tiny edge/IoT devices. Can Kubernetes help?

**It depends.**

- Full Kubernetes is too heavy for tiny devices; use **lightweight distributions** such as **k3s**, MicroK8s or k0s (single binary, low memory, SQLite/embedded etcd).
- It makes sense when you have fleets of edge sites and want the same declarative, GitOps-driven deploys as in the cloud (for example with Rancher Fleet or Flux).
- For a handful of devices or very constrained hardware (microcontrollers), use plain Docker/systemd or a device-management service like AWS IoT Greengrass.
- Plan for flaky networks: agents must keep working offline and sync when connected.

### Q13. Managed Kubernetes (EKS/AKS/GKE) or self-managed (kubeadm)? When each?

**It depends**, but default to **managed**.

- **Managed**: the provider runs and patches the control plane (API server, etcd) with an SLA; you focus on nodes and workloads. Best for cloud-based teams. Options like GKE Autopilot, EKS Auto Mode and Fargate also reduce node work.
- **Self-managed (kubeadm, kops, Cluster API, Talos, RKE2)**: needed for on-prem/bare metal, air-gapped sites, custom control-plane flags, or strict sovereignty rules.
- Self-managed means you own etcd backups, certificate rotation, HA control plane and every upgrade.
- Pick the lowest operational burden that still satisfies your constraints.

## Advanced / Scenario-based

### Q14. We must run on-prem and in two clouds and avoid vendor lock-in. Verdict?

**Use Kubernetes.**

- Kubernetes is the common API across EKS, AKS, GKE and on-prem (Rancher, OpenShift, Cluster API, Anthos-style fleets), so manifests, Helm charts and GitOps pipelines are largely portable.
- Use open standards: Prometheus/OpenTelemetry, Istio/Linkerd or Cilium, Crossplane or Terraform for infrastructure.
- Be honest about the limits: **lock-in moves rather than disappears**. Load balancers, IAM, storage classes, managed databases and queues are still provider-specific.
- Portability has a price: a lowest-common-denominator design and more platform work. Only pay it if the requirement is real (regulation, customer contracts, M&A), not hypothetical.

### Q15. We run ML training and inference with GPUs and bursty batch jobs. Kubernetes?

**Use Kubernetes** (or a managed ML platform) when you have many jobs and GPUs to share.

- Kubernetes schedules **GPU** nodes via the NVIDIA device plugin/GPU Operator, with taints, tolerations and node selectors to isolate expensive nodes.
- Cluster Autoscaler or **Karpenter** can add GPU/Spot nodes for bursts and remove them afterwards, which cuts cost.
- Ecosystem fit: Kubeflow, Ray (KubeRay), Argo Workflows, Volcano/Kueue for gang scheduling and queues.
- Alternatives: **SageMaker**, Vertex AI or AWS Batch if you want fewer ops and one team trains occasionally; a single GPU VM if workloads are small. Choose K8s when scale, sharing or custom pipelines justify the platform.

### Q16. We are in a regulated industry (finance/health) and need fine-grained network control and RBAC. Does that push us to Kubernetes?

**It depends.** Kubernetes can meet strict controls, but it does not make you compliant by itself.

- Strengths: RBAC, **NetworkPolicy** (default-deny, namespace isolation), Pod Security Standards, admission control (OPA Gatekeeper/Kyverno), audit logs, image signing and policy-as-code.
- Gaps to own: secrets encryption (KMS), runtime security, supply chain scanning, node patching, and a shared-kernel risk (containers are weaker isolation than VMs; consider separate clusters or sandboxed runtimes for hostile multi-tenancy).
- Managed alternatives like ECS Fargate (each task in its own micro-VM) or Lambda can be simpler to certify when needs are modest.
- Choose K8s when you need the granular, auditable, declarative controls across many workloads, and budget the security engineering.

### Q17. We already run on AWS ECS and it works. Should we migrate to EKS?

**Don't use Kubernetes** (do not migrate) unless a concrete gap forces it.

- ECS is simpler, deeply integrated with IAM, ALB, CloudWatch, and Fargate removes node management. Many organizations run large fleets happily on it.
- Valid reasons to move: need for multi-cloud/on-prem portability, the Kubernetes ecosystem (operators, Helm, Argo, service mesh, Karpenter), advanced scheduling/CRDs, or hiring and standardizing on K8s skills across the company.
- Migration costs: rewriting task definitions to manifests, networking/IAM (IRSA/Pod Identity) redesign, new observability and runbooks, and a parallel-run period.
- "Because everyone uses Kubernetes" is not a reason. Write a cost-benefit case first.

### Q18. What are the hidden costs of Kubernetes that people forget?

**It depends** on your team, but they are real and recurring.

- **Upgrades**: a new minor version about every 4 months (about 3 per year), and each version is supported for roughly 14 months on EKS standard support; extended support costs extra. Add-ons, CRDs and deprecated APIs need testing every cycle.
- **Operations**: on-call, node patching/AMI rotation, capacity and autoscaling tuning, etcd/control-plane issues if self-managed.
- **Security**: RBAC hygiene, image scanning, CVE patching, secrets management, policy engines.
- **Observability**: Prometheus/Grafana/Loki or a paid vendor, tracing, log storage; often a big bill.
- **Platform and people**: CI/CD, ingress, DNS, certs, cost tools, onboarding, and engineers who understand it. Ignoring these makes the "free" open-source platform expensive.

### Q19. We decided to adopt Kubernetes. How do you migrate gradually and safely?

**Use Kubernetes**, but incrementally, not as a big bang.

- Start with a **platform foundation**: one managed cluster, IaC (Terraform), GitOps, observability, a standard Helm/Kustomize template and security baseline.
- Move **stateless, low-risk services first**; keep databases and legacy systems where they are (RDS, VMs) and connect them over the network.
- Use the **strangler fig pattern**: route traffic through a gateway/load balancer and shift endpoints to new services in K8s with weighted routing (ALB weighted targets, Istio, Argo Rollouts canaries), with rollback by flipping weights.
- Containerize and add health checks, 12-factor config and graceful shutdown before moving. Retire old infrastructure only after metrics prove stability.

### Q20. In an interview you get 60 seconds: what is your framework for deciding if a team should adopt Kubernetes?

**It depends**, and the decision framework is the answer.

- **Problem first**: which pain exists today (deploy speed, scaling, cost, portability, compliance)? Can a simpler tool solve it?
- **Scale and complexity**: number of services, teams, environments, traffic variability. Few services usually means ECS Fargate/Cloud Run/PaaS; dozens means K8s.
- **Capability**: do we have, or can we fund, platform skills and on-call? Prefer managed (EKS/GKE/AKS) over self-managed.
- **Constraints**: multi-cloud, on-prem, GPU, compliance, legacy/Windows, edge.
- **Cost and reversibility**: include total cost of ownership, start small with stateless workloads, keep apps containerized and portable, and set explicit triggers to revisit the decision.
