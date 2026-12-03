# Interview Questions: When (Not) to Use Kubernetes

Senior interviewers शायद ही पूछते हैं "Pod क्या होता है?"; वे पूछते हैं "क्या आप यहाँ Kubernetes इस्तेमाल करेंगे?"। ये scenario questions judgment परखते हैं: हर answer verdict से शुरू होता है, फिर reasoning, trade-offs और concrete alternatives।

**Quick decision checklist**

| Signal | Kubernetes की ओर | Simpler option की ओर |
| ------ | --------------- | ------------------- |
| Services की संख्या | कई दर्जन services, कई teams | 1 से 5 services, एक team |
| Traffic pattern | Variable, कई workloads की autoscaling चाहिए | Steady या बहुत छोटा, या पूरी तरह event-driven |
| Team skills | Dedicated platform/SRE लोग या मज़बूत K8s skills | K8s experience नहीं, ops capacity नहीं |
| Portability | Multi-cloud, hybrid या on-prem सच में requirement है | एक cloud पर खुश हैं |
| Workload type | Mixed: APIs, workers, batch, GPU, operators | एक web app, static site, या short functions |
| Compliance और isolation | Fine-grained RBAC, NetworkPolicy, policy-as-code चाहिए | Standard managed-service controls काफ़ी हैं |
| Time और budget | Platform investment planned और funded है | Hard deadline, छोटा budget |
| State | ज़्यादातर stateless; data managed services में | Heavy stateful data जिसकी आपको देखभाल करनी पड़ेगी |

## Beginner

### Q1. Kubernetes कब make sense करता है?

**It depends.** तब चुनें जब problem कई containerized workloads को orchestrate करने की हो, सिर्फ़ एक app चलाने की नहीं।

- कई services और teams जिन्हें deploy, scale, rollback और observe करने का एक consistent तरीका चाहिए।
- Self-healing, rolling updates, autoscaling (HPA/Cluster Autoscaler/Karpenter) और cost के लिए bin-packing चाहिए।
- Clouds/on-prem के पार portability चाहिए, या platform बनाने के लिए extensible API (CRDs, operators) चाहिए।
- अगर इनमें से कुछ भी सच नहीं है, तो simpler runtime cost और time में लगभग हमेशा जीतता है।

### Q2. 3 लोगों के startup के पास एक monolith है और लगभग 200 users। Kubernetes या नहीं?

**Don't use Kubernetes.**

- Team का सबसे दुर्लभ resource time है। Cluster networking, ingress, IAM, upgrades, monitoring और on-call जोड़ता है जो product-market fit खोजने में मदद नहीं करते।
- **Managed PaaS** (Elastic Beanstalk, Heroku-style PaaS, Render, Fly.io), **ECS Fargate** (या ECS Express Mode), **Google Cloud Run**, **Azure Container Apps**, या **एक VM + Docker Compose** पर एक container या process HTTPS, deploys और restarts बहुत कम मेहनत में दे देता है।
- Managed database (RDS/Cloud SQL) इस्तेमाल करें और CI pipeline जो image build करके deploy करे।
- फिर भी containerize करें: Docker image से product और team बड़े होने पर बाद में Kubernetes पर जाने का रास्ता खुला रहता है।

### Q3. हमारी एक static marketing website है। क्या उसे Kubernetes पर चलाना चाहिए?

**Don't use Kubernetes.**

- Static files को compute नहीं चाहिए: **S3 + CloudFront**, Cloudflare Pages, **Vercel**, **Netlify**, या GitHub Pages पर host करें।
- Global CDN, free/सस्ता TLS, instant rollbacks मिलते हैं और patch करने के लिए कोई server नहीं।
- EKS पर LoadBalancer के पीछे nginx Pods चलाना ज़्यादा पैसा लगाता है, failure modes बढ़ाता है और CDN से ख़राब latency देता है।
- Cluster में तभी रखें जब platform team एक ही deployment path mandate करे और cost नगण्य हो; तब भी यह policy choice है, technical need नहीं।

### Q4. क्या एक VM पर Docker Compose काफ़ी है? हम इसे कब outgrow करते हैं?

**It depends.** एक छोटी team और कुछ containers के लिए, एक VM पर Compose एकदम अच्छा production setup है।

- ठीक है जब: कुछ services, deploy पर थोड़ी downtime acceptable है, एक VM की capacity काफ़ी है, और backups plus restart policy है।
- Outgrow तब होता है जब: **zero-downtime rolling deploys**, एक से ज़्यादा machine, host मर जाए तो automatic rescheduling, autoscaling, या कई teams independently deploy करती हैं।
- Kubernetes पर कूदने से पहले बीच के steps देखें: ECS Fargate, Cloud Run, या Nomad।
- Kubernetes पर तब जाएँ जब services/hosts इतने हों कि हाथ से बने scripts bottleneck बन जाएँ।

### Q5. "हमारे CTO को Kubernetes चाहिए क्योंकि वह trendy है।" आप क्या answer देंगे?

**It depends.** सीधा no न बोलें; questions और data के साथ जवाब दें।

- पूछें Kubernetes को कौन सी problem solve करनी है: deploy speed, scaling, portability, cost, hiring? Requirements लिख लें।
- Options को total cost of ownership पर compare करें: people-time, cloud bill, learning curve, risk। Managed alternatives (ECS Fargate, Cloud Run) भी शामिल करें।
- Big-bang commitment की जगह छोटा, time-boxed proof of concept success criteria के साथ propose करें।
- अगर requirements को सच में ज़रूरत है, तो yes बोलें और platform owner और training budget माँगें। नहीं तो लिखें कि simpler option क्यों जीता और named triggers hit होने पर revisit करें (जैसे "15 से ज़्यादा services" या "दूसरा cloud")।

### Q6. Team को Kubernetes नहीं आता और 6 हफ़्ते की hard deadline है। आप क्या करेंगे?

इस deadline के लिए **Don't use Kubernetes.**

- K8s सीखना, CI/CD, ingress, secrets, observability और security baselines बनाना नई team के लिए महीनों का काम है, और गलतियाँ production में दिखती हैं।
- जो team को आता है या सबसे managed option पर ship करें: ECS Fargate, Cloud Run, Elastic Beanstalk, App Service, या Compose वाली VM।
- App को 12-factor और containerized रखें ताकि migration possible रहे।
- बाद का phase plan करें: लोगों को train करें, पहले non-critical workload EKS पर चलाएँ, फिर deadline का pressure हटने के बाद migrate करें।

## Intermediate

### Q7. हमारे पास 8 teams के 40 microservices हैं और consistent deploys और autoscaling चाहिए। Verdict?

**Use Kubernetes.**

- यह sweet spot है: एक uniform API (Deployments, Services, HPA, PodDisruptionBudgets) जो हर team एक ही तरीके से इस्तेमाल करती है।
- Namespaces, ResourceQuotas, RBAC और NetworkPolicy multi-tenant isolation देते हैं; GitOps (Argo CD/Flux) auditable, repeatable deploys देता है।
- Shared nodes पर कई छोटी services को bin-pack करना 40 अलग ECS services/VM groups के underused रहने से सस्ता है।
- Service meshes, Ingress/Gateway API और operator ecosystem cross-cutting needs एक बार solve कर देते हैं।
- Caveat: आपको platform team (या EKS/GKE/AKS जैसी managed service) और golden-path templates चाहिए, वरना हर team YAML दोबारा invent करेगी।

### Q8. हमारे पास sporadic, event-driven jobs हैं (S3 uploads, queue messages)। Lambda या Kubernetes?

**It depends**, लेकिन default **serverless** है।

- **Lambda** (या Cloud Run jobs, Azure Functions) short, bursty, unpredictable काम के लिए fit है: scale to zero, per invocation pay, कोई nodes manage नहीं। Limits: 15 मिनट max duration, memory/package size caps, cold starts, vendor-specific triggers।
- **Kubernetes Jobs/CronJobs** long-running, heavy या custom-runtime batch काम के लिए fit हैं, ख़ासकर जब cluster पहले से है।
- **KEDA** Kubernetes को queue depth (SQS, Kafka) से workers scale करने देता है, zero तक भी, जब आप पहले से K8s चलाते हैं और portability चाहिए तो अच्छा बीच का रास्ता।
- सिर्फ़ कुछ event handlers के लिए cluster खड़ा न करें।

### Q9. Production database Kubernetes पर चलानी चाहिए या RDS इस्तेमाल करना चाहिए?

**It depends**, लेकिन आम तौर पर **managed database इस्तेमाल करें** (RDS/Aurora, Cloud SQL, Azure Database)।

- Managed services backups, point-in-time recovery, patching, failover और monitoring देती हैं जो वरना आपको खुद build और operate करना पड़ता।
- Kubernetes stateful systems **StatefulSets**, PersistentVolumes (EBS CSI) और mature **operators** (CloudNativePG, Percona, Kafka के लिए Strimzi) से चला सकता है, लेकिन backups, upgrades, storage performance और failure recovery आपकी ज़िम्मेदारी है।
- K8s पर database तब make sense करती है जब on-prem/air-gapped environments, multi-cloud portability, कई छोटी per-tenant databases, या ऐसी database चाहिए जो RDS offer नहीं करता।
- Rule of thumb: stateless apps K8s पर, critical data managed services में, जब तक operational maturity न हो।

### Q10. हमारा workload छोटा है: दो services, light traffic। EKS control plane plus nodes का cost app से ज़्यादा है। अब क्या?

**Don't use Kubernetes.**

- EKS control plane के लिए **$0.10 per hour (लगभग $73/month) per cluster** लेता है, worker nodes, load balancers, NAT gateways और logging से पहले। एक छोटी app का cost उस overhead से कम हो सकता है।
- Availability के लिए AZs के पार कम से कम 2 nodes चाहिए, plus system add-ons (CoreDNS, CNI, ingress controller, metrics) जो resources खाते हैं।
- **ECS Fargate** में control plane fee नहीं, सिर्फ़ task CPU/memory का पैसा; **Cloud Run** और Lambda scale to zero कर सकते हैं; एक single VM और सस्ती है।
- जब service count और node utilization fixed platform cost को justify करें तब revisit करें।

### Q11. हमारी legacy Windows/.NET Framework application है। क्या Kubernetes fit है?

जब तक strong reason न हो, **Don't use Kubernetes.**

- Kubernetes **Windows worker nodes** और Windows containers support करता है, लेकिन control plane Linux ही होना चाहिए, images बड़ी होती हैं, node choices limited हैं, और कई features (privileged containers, कुछ CNI/CSI options) restricted या immature हैं।
- .NET Framework (not .NET 6+) सिर्फ़ Windows containers पर चलता है; सस्ती Linux nodes पर नहीं जा सकता।
- Practical options: EC2/Azure VMs पर lift-and-shift, Windows के लिए Elastic Beanstalk, Azure App Service, या Windows पर ECS।
- बेहतर long-term रास्ता modern **.NET (Core)** पर port करना है, जो Kubernetes पर Linux containers में अच्छी तरह चलता है।

### Q12. हमें tiny edge/IoT devices पर workloads चलाने हैं। क्या Kubernetes मदद करेगा?

**It depends.**

- Full Kubernetes tiny devices के लिए बहुत heavy है; **lightweight distributions** इस्तेमाल करें जैसे **k3s**, MicroK8s या k0s (single binary, कम memory, SQLite/embedded etcd)।
- यह तब make sense करता है जब edge sites के fleets हों और cloud जैसा ही declarative, GitOps-driven deploy चाहिए (जैसे Rancher Fleet या Flux से)।
- कुछ devices या बहुत constrained hardware (microcontrollers) के लिए plain Docker/systemd या AWS IoT Greengrass जैसी device-management service इस्तेमाल करें।
- Flaky networks के लिए plan करें: agents को offline काम करते रहना चाहिए और connect होने पर sync करना चाहिए।

### Q13. Managed Kubernetes (EKS/AKS/GKE) या self-managed (kubeadm)? कब कौन सा?

**It depends**, लेकिन default **managed** रखें।

- **Managed**: provider control plane (API server, etcd) चलाता और patch करता है SLA के साथ; आप nodes और workloads पर focus करते हैं। Cloud-based teams के लिए best। GKE Autopilot, EKS Auto Mode और Fargate जैसे options node का काम भी कम करते हैं।
- **Self-managed (kubeadm, kops, Cluster API, Talos, RKE2)**: on-prem/bare metal, air-gapped sites, custom control-plane flags, या strict sovereignty rules के लिए ज़रूरी।
- Self-managed का मतलब etcd backups, certificate rotation, HA control plane और हर upgrade आपका।
- जो सबसे कम operational burden हो और फिर भी आपके constraints satisfy करे, वही चुनें।

## Advanced / Scenario-based

### Q14. हमें on-prem और दो clouds में चलाना है और vendor lock-in avoid करना है। Verdict?

**Use Kubernetes.**

- Kubernetes EKS, AKS, GKE और on-prem (Rancher, OpenShift, Cluster API, Anthos-style fleets) के पार common API है, इसलिए manifests, Helm charts और GitOps pipelines काफ़ी हद तक portable हैं।
- Open standards इस्तेमाल करें: Prometheus/OpenTelemetry, Istio/Linkerd या Cilium, infrastructure के लिए Crossplane या Terraform।
- Limits के बारे में honest रहें: **lock-in गायब नहीं होता, shift हो जाता है**। Load balancers, IAM, storage classes, managed databases और queues अभी भी provider-specific हैं।
- Portability की कीमत है: lowest-common-denominator design और ज़्यादा platform काम। तभी दें जब requirement सच्ची हो (regulation, customer contracts, M&A), hypothetical नहीं।

### Q15. हम GPUs के साथ ML training और inference और bursty batch jobs चलाते हैं। Kubernetes?

जब बहुत सारे jobs और share करने के लिए GPUs हों तब **Use Kubernetes** (या managed ML platform)।

- Kubernetes **GPU** nodes को NVIDIA device plugin/GPU Operator से schedule करता है, taints, tolerations और node selectors से महँगे nodes को isolate करके।
- Cluster Autoscaler या **Karpenter** bursts के लिए GPU/Spot nodes जोड़कर बाद में हटा सकते हैं, जिससे cost घटती है।
- Ecosystem fit: Kubeflow, Ray (KubeRay), Argo Workflows, gang scheduling और queues के लिए Volcano/Kueue।
- Alternatives: **SageMaker**, Vertex AI या AWS Batch जब कम ops चाहिए और एक team कभी-कभी train करती है; workloads छोटे हों तो single GPU VM। K8s तब चुनें जब scale, sharing या custom pipelines platform को justify करें।

### Q16. हम regulated industry (finance/health) में हैं और fine-grained network control और RBAC चाहिए। क्या यह हमें Kubernetes की ओर धकेलता है?

**It depends.** Kubernetes strict controls meet कर सकता है, लेकिन वह खुद आपको compliant नहीं बनाता।

- Strengths: RBAC, **NetworkPolicy** (default-deny, namespace isolation), Pod Security Standards, admission control (OPA Gatekeeper/Kyverno), audit logs, image signing और policy-as-code।
- Gaps जो आपको own करने हैं: secrets encryption (KMS), runtime security, supply chain scanning, node patching, और shared-kernel risk (containers VMs से कमज़ोर isolation देते हैं; hostile multi-tenancy के लिए अलग clusters या sandboxed runtimes सोचें)।
- Managed alternatives जैसे ECS Fargate (हर task अपने micro-VM में) या Lambda needs modest होने पर certify करना आसान हो सकता है।
- K8s तब चुनें जब कई workloads पर granular, auditable, declarative controls चाहिए, और security engineering का budget रखें।

### Q17. हम already AWS ECS पर चलाते हैं और वह काम कर रहा है। क्या EKS पर migrate करना चाहिए?

जब तक कोई concrete gap मजबूर न करे, **Don't use Kubernetes** (migrate मत करें)।

- ECS simpler है, IAM, ALB, CloudWatch के साथ deeply integrated है, और Fargate node management हटा देता है। बहुत organizations बड़े fleets खुशी से इसी पर चलाते हैं।
- Move करने के valid reasons: multi-cloud/on-prem portability, Kubernetes ecosystem (operators, Helm, Argo, service mesh, Karpenter), advanced scheduling/CRDs, या company-wide K8s skills पर hiring और standardize करना।
- Migration costs: task definitions को manifests में rewrite करना, networking/IAM (IRSA/Pod Identity) redesign, नया observability और runbooks, और parallel-run period।
- "क्योंकि सब Kubernetes इस्तेमाल करते हैं" reason नहीं है। पहले cost-benefit case लिखें।

### Q18. Kubernetes के वे hidden costs कौन से हैं जो लोग भूल जाते हैं?

**It depends** आपकी team पर, लेकिन ये real और recurring हैं।

- **Upgrades**: लगभग हर 4 महीने में नया minor version (साल में लगभग 3), और EKS standard support पर हर version लगभग 14 महीने supported है; extended support का extra पैसा लगता है। Add-ons, CRDs और deprecated APIs को हर cycle test करना पड़ता है।
- **Operations**: on-call, node patching/AMI rotation, capacity और autoscaling tuning, self-managed हो तो etcd/control-plane issues।
- **Security**: RBAC hygiene, image scanning, CVE patching, secrets management, policy engines।
- **Observability**: Prometheus/Grafana/Loki या paid vendor, tracing, log storage; अक्सर बड़ा bill।
- **Platform और people**: CI/CD, ingress, DNS, certs, cost tools, onboarding, और वे engineers जो इसे समझते हैं। इन्हें ignore करने से "free" open-source platform महँगा हो जाता है।

### Q19. हमने Kubernetes adopt करने का decide किया। Gradually और safely migrate कैसे करेंगे?

**Use Kubernetes**, लेकिन incrementally, big bang नहीं।

- **Platform foundation** से शुरू करें: एक managed cluster, IaC (Terraform), GitOps, observability, standard Helm/Kustomize template और security baseline।
- **Stateless, low-risk services पहले** move करें; databases और legacy systems जहाँ हैं वहीं रखें (RDS, VMs) और network से connect करें।
- **Strangler fig pattern** इस्तेमाल करें: traffic gateway/load balancer से route करें और endpoints को weighted routing से K8s की नई services पर shift करें (ALB weighted targets, Istio, Argo Rollouts canaries), rollback weights flip करके।
- Move से पहले containerize करें और health checks, 12-factor config और graceful shutdown जोड़ें। पुराना infrastructure तभी retire करें जब metrics stability prove कर दें।

### Q20. Interview में 60 seconds मिले: team को Kubernetes adopt करना चाहिए या नहीं, यह decide करने का आपका framework क्या है?

**It depends**, और decision framework ही answer है।

- **Problem first**: आज कौन सा pain है (deploy speed, scaling, cost, portability, compliance)? क्या simpler tool solve कर सकता है?
- **Scale और complexity**: services, teams, environments की संख्या, traffic variability। कम services का मतलब आम तौर पर ECS Fargate/Cloud Run/PaaS; दर्जनों का मतलब K8s।
- **Capability**: क्या हमारे पास platform skills और on-call है, या हम fund कर सकते हैं? Self-managed से ज़्यादा managed (EKS/GKE/AKS) prefer करें।
- **Constraints**: multi-cloud, on-prem, GPU, compliance, legacy/Windows, edge।
- **Cost और reversibility**: total cost of ownership शामिल करें, stateless workloads से छोटा शुरू करें, apps को containerized और portable रखें, और decision revisit करने के explicit triggers set करें।
