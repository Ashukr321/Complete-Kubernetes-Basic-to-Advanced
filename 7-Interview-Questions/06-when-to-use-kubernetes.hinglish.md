# Interview Questions: When (Not) to Use Kubernetes

Senior interviewers shayad hi poochte hain "Pod kya hota hai?"; woh poochte hain "kya aap yahan Kubernetes use karoge?". Yeh scenario questions judgment test karte hain: har answer verdict se start hota hai, phir reasoning, trade-offs aur concrete alternatives.

**Quick decision checklist**

| Signal | Kubernetes ki taraf | Simpler option ki taraf |
| ------ | --------------- | ------------------- |
| Services ki ginti | Kai dozen services, kai teams | 1 se 5 services, ek team |
| Traffic pattern | Variable, kai workloads ki autoscaling chahiye | Steady ya bahut chhota, ya poora event-driven |
| Team skills | Dedicated platform/SRE log ya strong K8s skills | K8s experience nahi, ops capacity nahi |
| Portability | Multi-cloud, hybrid ya on-prem sach mein requirement hai | Ek cloud par khush hain |
| Workload type | Mixed: APIs, workers, batch, GPU, operators | Ek web app, static site, ya short functions |
| Compliance aur isolation | Fine-grained RBAC, NetworkPolicy, policy-as-code chahiye | Standard managed-service controls kaafi hain |
| Time aur budget | Platform investment planned aur funded hai | Hard deadline, chhota budget |
| State | Zyadatar stateless; data managed services mein | Heavy stateful data jise aapko babysit karna padega |

## Beginner

### Q1. Kubernetes kab make sense karta hai?

**It depends.** Tab choose karo jab problem kai containerized workloads ko orchestrate karne ki ho, sirf ek app chalane ki nahi.

- Kai services aur teams jinhe deploy, scale, rollback aur observe karne ka ek consistent tareeka chahiye.
- Self-healing, rolling updates, autoscaling (HPA/Cluster Autoscaler/Karpenter) aur cost ke liye bin-packing chahiye.
- Clouds/on-prem ke across portability chahiye, ya platform banane ke liye extensible API (CRDs, operators) chahiye.
- Agar inme se kuch bhi sach nahi hai, to simpler runtime cost aur time mein almost hamesha jeetta hai.

### Q2. 3 logon ke startup ke paas ek monolith hai aur lagbhag 200 users. Kubernetes ya nahi?

**Don't use Kubernetes.**

- Team ka sabse scarce resource time hai. Cluster networking, ingress, IAM, upgrades, monitoring aur on-call add karta hai jo product-market fit dhoondhne mein help nahi karte.
- **Managed PaaS** (Elastic Beanstalk, Heroku-style PaaS, Render, Fly.io), **ECS Fargate** (ya ECS Express Mode), **Google Cloud Run**, **Azure Container Apps**, ya **ek VM + Docker Compose** par ek container ya process HTTPS, deploys aur restarts bahut kam mehnat mein de deta hai.
- Managed database (RDS/Cloud SQL) use karo aur CI pipeline jo image build karke deploy kare.
- Phir bhi containerize karo: Docker image se product aur team bade hone par baad mein Kubernetes par jaane ka rasta khula rehta hai.

### Q3. Humari ek static marketing website hai. Kya use Kubernetes par chalana chahiye?

**Don't use Kubernetes.**

- Static files ko compute nahi chahiye: **S3 + CloudFront**, Cloudflare Pages, **Vercel**, **Netlify**, ya GitHub Pages par host karo.
- Global CDN, free/sasta TLS, instant rollbacks milte hain aur patch karne ke liye koi server nahi.
- EKS par LoadBalancer ke peeche nginx Pods chalana zyada paisa lagata hai, failure modes badhata hai aur CDN se kharab latency deta hai.
- Cluster mein tabhi rakho jab platform team ek hi deployment path mandate kare aur cost negligible ho; tab bhi yeh policy choice hai, technical need nahi.

### Q4. Kya ek VM par Docker Compose kaafi hai? Hum ise kab outgrow karte hain?

**It depends.** Ek chhoti team aur kuch containers ke liye, ek VM par Compose perfectly acchha production setup hai.

- Theek hai jab: kuch services, deploy par thodi downtime acceptable hai, ek VM ki capacity kaafi hai, aur backups plus restart policy hai.
- Outgrow tab hota hai jab: **zero-downtime rolling deploys**, ek se zyada machine, host mar jaye to automatic rescheduling, autoscaling, ya kai teams independently deploy karti hain.
- Kubernetes par kudne se pehle beech ke steps dekho: ECS Fargate, Cloud Run, ya Nomad.
- Kubernetes par tab jao jab services/hosts itne hon ki haath se banaye scripts bottleneck ban jayein.

### Q5. "Humare CTO ko Kubernetes chahiye kyunki woh trendy hai." Aap kya answer doge?

**It depends.** Seedha no mat bolo; questions aur data ke saath jawab do.

- Poocho Kubernetes ko kaunsi problem solve karni hai: deploy speed, scaling, portability, cost, hiring? Requirements likh lo.
- Options ko total cost of ownership par compare karo: people-time, cloud bill, learning curve, risk. Managed alternatives (ECS Fargate, Cloud Run) bhi include karo.
- Big-bang commitment ki jagah chhota, time-boxed proof of concept success criteria ke saath propose karo.
- Agar requirements ko sach mein zaroorat hai, to yes bolo aur platform owner aur training budget maango. Nahi to likho ki simpler option kyun jeeta aur named triggers hit hone par revisit karo (jaise "15 se zyada services" ya "doosra cloud").

### Q6. Team ko Kubernetes nahi aata aur 6 hafte ki hard deadline hai. Aap kya karoge?

Is deadline ke liye **Don't use Kubernetes.**

- K8s seekhna, CI/CD, ingress, secrets, observability aur security baselines banana nayi team ke liye mahino ka kaam hai, aur galtiyan production mein dikhti hain.
- Jo team ko aata hai ya sabse managed option par ship karo: ECS Fargate, Cloud Run, Elastic Beanstalk, App Service, ya Compose wali VM.
- App ko 12-factor aur containerized rakho taaki migration possible rahe.
- Baad ka phase plan karo: logon ko train karo, pehle non-critical workload EKS par chalao, phir deadline ka pressure hatne ke baad migrate karo.

## Intermediate

### Q7. Humare paas 8 teams ke 40 microservices hain aur consistent deploys aur autoscaling chahiye. Verdict?

**Use Kubernetes.**

- Yeh sweet spot hai: ek uniform API (Deployments, Services, HPA, PodDisruptionBudgets) jo har team same tareeke se use karti hai.
- Namespaces, ResourceQuotas, RBAC aur NetworkPolicy multi-tenant isolation dete hain; GitOps (Argo CD/Flux) auditable, repeatable deploys deta hai.
- Shared nodes par kai chhoti services ko bin-pack karna 40 alag ECS services/VM groups ke underused rehne se sasta hai.
- Service meshes, Ingress/Gateway API aur operator ecosystem cross-cutting needs ek baar solve kar dete hain.
- Caveat: aapko platform team (ya EKS/GKE/AKS jaisi managed service) aur golden-path templates chahiye, warna har team YAML dobara invent karegi.

### Q8. Humare paas sporadic, event-driven jobs hain (S3 uploads, queue messages). Lambda ya Kubernetes?

**It depends**, lekin default **serverless** hai.

- **Lambda** (ya Cloud Run jobs, Azure Functions) short, bursty, unpredictable kaam ke liye fit hai: scale to zero, per invocation pay, koi nodes manage nahi. Limits: 15 minute max duration, memory/package size caps, cold starts, vendor-specific triggers.
- **Kubernetes Jobs/CronJobs** long-running, heavy ya custom-runtime batch kaam ke liye fit hain, khaaskar jab cluster pehle se hai.
- **KEDA** Kubernetes ko queue depth (SQS, Kafka) se workers scale karne deta hai, zero tak bhi, jab aap pehle se K8s chalate ho aur portability chahiye to accha beech ka raasta.
- Sirf kuch event handlers ke liye cluster khada mat karo.

### Q9. Production database Kubernetes par chalani chahiye ya RDS use karna chahiye?

**It depends**, lekin aam taur par **managed database use karo** (RDS/Aurora, Cloud SQL, Azure Database).

- Managed services backups, point-in-time recovery, patching, failover aur monitoring deti hain jo warna aapko khud build aur operate karna padta.
- Kubernetes stateful systems **StatefulSets**, PersistentVolumes (EBS CSI) aur mature **operators** (CloudNativePG, Percona, Kafka ke liye Strimzi) se chala sakta hai, lekin backups, upgrades, storage performance aur failure recovery aapki zimmedari hai.
- K8s par database tab make sense karti hai jab on-prem/air-gapped environments, multi-cloud portability, kai chhoti per-tenant databases, ya aisi database chahiye jo RDS offer nahi karta.
- Rule of thumb: stateless apps K8s par, critical data managed services mein, jab tak operational maturity na ho.

### Q10. Humara workload chhota hai: do services, light traffic. EKS control plane plus nodes ka cost app se zyada hai. Ab kya?

**Don't use Kubernetes.**

- EKS control plane ke liye **$0.10 per hour (lagbhag $73/month) per cluster** leta hai, worker nodes, load balancers, NAT gateways aur logging se pehle. Ek chhoti app ka cost us overhead se kam ho sakta hai.
- Availability ke liye AZs ke across kam se kam 2 nodes chahiye, plus system add-ons (CoreDNS, CNI, ingress controller, metrics) jo resources khate hain.
- **ECS Fargate** mein control plane fee nahi, sirf task CPU/memory ka paisa; **Cloud Run** aur Lambda scale to zero kar sakte hain; ek single VM aur sasti hai.
- Jab service count aur node utilization fixed platform cost justify karein tab revisit karo.

### Q11. Humari legacy Windows/.NET Framework application hai. Kya Kubernetes fit hai?

Jab tak strong reason na ho, **Don't use Kubernetes.**

- Kubernetes **Windows worker nodes** aur Windows containers support karta hai, lekin control plane Linux hi hona chahiye, images bade hote hain, node choices limited hain, aur kai features (privileged containers, kuch CNI/CSI options) restricted ya immature hain.
- .NET Framework (not .NET 6+) sirf Windows containers par chalta hai; sasti Linux nodes par nahi ja sakta.
- Practical options: EC2/Azure VMs par lift-and-shift, Windows ke liye Elastic Beanstalk, Azure App Service, ya Windows par ECS.
- Behtar long-term raasta modern **.NET (Core)** par port karna hai, jo Kubernetes par Linux containers mein acchi tarah chalta hai.

### Q12. Humein tiny edge/IoT devices par workloads chalane hain. Kya Kubernetes help karega?

**It depends.**

- Full Kubernetes tiny devices ke liye bahut heavy hai; **lightweight distributions** use karo jaise **k3s**, MicroK8s ya k0s (single binary, kam memory, SQLite/embedded etcd).
- Yeh tab make sense karta hai jab edge sites ke fleets hon aur cloud jaisa hi declarative, GitOps-driven deploy chahiye (jaise Rancher Fleet ya Flux se).
- Kuch devices ya bahut constrained hardware (microcontrollers) ke liye plain Docker/systemd ya AWS IoT Greengrass jaisi device-management service use karo.
- Flaky networks ke liye plan karo: agents ko offline kaam karte rehna chahiye aur connect hone par sync karna chahiye.

### Q13. Managed Kubernetes (EKS/AKS/GKE) ya self-managed (kubeadm)? Kab kaunsa?

**It depends**, lekin default **managed** rakho.

- **Managed**: provider control plane (API server, etcd) chalata aur patch karta hai SLA ke saath; aap nodes aur workloads par focus karte ho. Cloud-based teams ke liye best. GKE Autopilot, EKS Auto Mode aur Fargate jaise options node ka kaam bhi kam karte hain.
- **Self-managed (kubeadm, kops, Cluster API, Talos, RKE2)**: on-prem/bare metal, air-gapped sites, custom control-plane flags, ya strict sovereignty rules ke liye zaroori.
- Self-managed ka matlab etcd backups, certificate rotation, HA control plane aur har upgrade aapka.
- Jo sabse kam operational burden ho aur phir bhi aapke constraints satisfy kare, wahi chuno.

## Advanced / Scenario-based

### Q14. Humein on-prem aur do clouds mein chalana hai aur vendor lock-in avoid karna hai. Verdict?

**Use Kubernetes.**

- Kubernetes EKS, AKS, GKE aur on-prem (Rancher, OpenShift, Cluster API, Anthos-style fleets) ke across common API hai, isliye manifests, Helm charts aur GitOps pipelines largely portable hain.
- Open standards use karo: Prometheus/OpenTelemetry, Istio/Linkerd ya Cilium, infrastructure ke liye Crossplane ya Terraform.
- Limits ke baare mein honest raho: **lock-in gayab nahi hota, shift ho jata hai**. Load balancers, IAM, storage classes, managed databases aur queues abhi bhi provider-specific hain.
- Portability ki keemat hai: lowest-common-denominator design aur zyada platform kaam. Tabhi do jab requirement sach ho (regulation, customer contracts, M&A), hypothetical nahi.

### Q15. Hum GPUs ke saath ML training aur inference aur bursty batch jobs chalate hain. Kubernetes?

Jab bahut saare jobs aur share karne ke liye GPUs hon tab **Use Kubernetes** (ya managed ML platform).

- Kubernetes **GPU** nodes ko NVIDIA device plugin/GPU Operator se schedule karta hai, taints, tolerations aur node selectors se mehenge nodes ko isolate karke.
- Cluster Autoscaler ya **Karpenter** bursts ke liye GPU/Spot nodes add karke baad mein hata sakte hain, jisse cost kam hoti hai.
- Ecosystem fit: Kubeflow, Ray (KubeRay), Argo Workflows, gang scheduling aur queues ke liye Volcano/Kueue.
- Alternatives: **SageMaker**, Vertex AI ya AWS Batch jab kam ops chahiye aur ek team kabhi-kabhi train karti hai; workloads chhote hon to single GPU VM. K8s tab chuno jab scale, sharing ya custom pipelines platform ko justify karein.

### Q16. Hum regulated industry (finance/health) mein hain aur fine-grained network control aur RBAC chahiye. Kya yeh humein Kubernetes ki taraf dhakelta hai?

**It depends.** Kubernetes strict controls meet kar sakta hai, lekin woh khud aapko compliant nahi banata.

- Strengths: RBAC, **NetworkPolicy** (default-deny, namespace isolation), Pod Security Standards, admission control (OPA Gatekeeper/Kyverno), audit logs, image signing aur policy-as-code.
- Gaps jo aapko own karne hain: secrets encryption (KMS), runtime security, supply chain scanning, node patching, aur shared-kernel risk (containers VMs se weak isolation dete hain; hostile multi-tenancy ke liye alag clusters ya sandboxed runtimes socho).
- Managed alternatives jaise ECS Fargate (har task apne micro-VM mein) ya Lambda needs modest hone par certify karna aasan ho sakta hai.
- K8s tab chuno jab kai workloads par granular, auditable, declarative controls chahiye, aur security engineering ka budget rakho.

### Q17. Hum already AWS ECS par chalate hain aur woh kaam kar raha hai. Kya EKS par migrate karna chahiye?

Jab tak koi concrete gap majboor na kare, **Don't use Kubernetes** (migrate mat karo).

- ECS simpler hai, IAM, ALB, CloudWatch ke saath deeply integrated hai, aur Fargate node management hata deta hai. Bahut organizations bade fleets khushi se isi par chalate hain.
- Move karne ke valid reasons: multi-cloud/on-prem portability, Kubernetes ecosystem (operators, Helm, Argo, service mesh, Karpenter), advanced scheduling/CRDs, ya company-wide K8s skills par hiring aur standardize karna.
- Migration costs: task definitions ko manifests mein rewrite karna, networking/IAM (IRSA/Pod Identity) redesign, naya observability aur runbooks, aur parallel-run period.
- "Kyunki sab Kubernetes use karte hain" reason nahi hai. Pehle cost-benefit case likho.

### Q18. Kubernetes ke woh hidden costs kaunse hain jo log bhool jaate hain?

**It depends** aapki team par, lekin yeh real aur recurring hain.

- **Upgrades**: lagbhag har 4 mahine mein naya minor version (saal mein lagbhag 3), aur EKS standard support par har version lagbhag 14 mahine supported hai; extended support ka extra paisa lagta hai. Add-ons, CRDs aur deprecated APIs ko har cycle test karna padta hai.
- **Operations**: on-call, node patching/AMI rotation, capacity aur autoscaling tuning, self-managed ho to etcd/control-plane issues.
- **Security**: RBAC hygiene, image scanning, CVE patching, secrets management, policy engines.
- **Observability**: Prometheus/Grafana/Loki ya paid vendor, tracing, log storage; aksar bada bill.
- **Platform aur people**: CI/CD, ingress, DNS, certs, cost tools, onboarding, aur woh engineers jo ise samajhte hain. Inhe ignore karne se "free" open-source platform mehenga ho jata hai.

### Q19. Humne Kubernetes adopt karne ka decide kiya. Gradually aur safely migrate kaise karoge?

**Use Kubernetes**, lekin incrementally, big bang nahi.

- **Platform foundation** se start karo: ek managed cluster, IaC (Terraform), GitOps, observability, standard Helm/Kustomize template aur security baseline.
- **Stateless, low-risk services pehle** move karo; databases aur legacy systems jahan hain wahin rakho (RDS, VMs) aur network se connect karo.
- **Strangler fig pattern** use karo: traffic gateway/load balancer se route karo aur endpoints ko weighted routing se K8s ki nayi services par shift karo (ALB weighted targets, Istio, Argo Rollouts canaries), rollback weights flip karke.
- Move se pehle containerize karo aur health checks, 12-factor config aur graceful shutdown add karo. Purana infrastructure tabhi retire karo jab metrics stability prove kar dein.

### Q20. Interview mein 60 seconds mile: team ko Kubernetes adopt karna chahiye ya nahi, yeh decide karne ka aapka framework kya hai?

**It depends**, aur decision framework hi answer hai.

- **Problem first**: aaj kaunsa pain hai (deploy speed, scaling, cost, portability, compliance)? Kya simpler tool solve kar sakta hai?
- **Scale aur complexity**: services, teams, environments ki ginti, traffic variability. Kam services ka matlab aam taur par ECS Fargate/Cloud Run/PaaS; dozens ka matlab K8s.
- **Capability**: kya hamare paas platform skills aur on-call hai, ya hum fund kar sakte hain? Self-managed se zyada managed (EKS/GKE/AKS) prefer karo.
- **Constraints**: multi-cloud, on-prem, GPU, compliance, legacy/Windows, edge.
- **Cost aur reversibility**: total cost of ownership include karo, stateless workloads se chhota start karo, apps ko containerized aur portable rakho, aur decision revisit karne ke explicit triggers set karo.
