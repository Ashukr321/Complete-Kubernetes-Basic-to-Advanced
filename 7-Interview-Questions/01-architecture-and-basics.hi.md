# Interview Questions: Kubernetes Architecture and Basics

ये प्रश्न बताते हैं कि Kubernetes क्यों इस्तेमाल होता है, cluster कैसे बना होता है, और `kubectl apply` चलाने पर अंदर क्या होता है।

## Beginner

### Q1. हमें Kubernetes क्यों चाहिए? Manual container deployment में क्या समस्याएँ हैं?

- Container crash हो जाए तो कोई उसे अपने-आप restart नहीं करता।
- Traffic बढ़े तो ज़्यादा containers चाहिए; traffic घटे तो पैसा बर्बाद। Manual scaling धीमी है।
- कई containers और machines के बीच built-in load balancing और service discovery नहीं होती।
- नया version बिना downtime के rollout करना और rollback करना हाथ से मुश्किल है।
- Kubernetes (K8s) यह सब automate करता है: self-healing, scaling, load balancing, rollout/rollback, और कई machines पर scheduling।

### Q2. Kubernetes क्या है?

- एक open-source **container orchestration** platform (Google ने बनाया, अब CNCF के अंतर्गत)।
- आप YAML में **desired state** बताते हैं (जैसे "इस image की 3 replicas"); Kubernetes लगातार कोशिश करता है कि **actual state** वही बन जाए।
- यह एक platform है जो machines के **cluster** पर containerized apps चलाता और manage करता है।

### Q3. Cluster, Node और Pod क्या होते हैं?

| Term | मतलब |
| ---- | ------- |
| **Cluster** | Control plane + कुछ worker Nodes |
| **Node** | एक machine (VM या physical) जो workloads चलाती है |
| **Pod** | सबसे छोटी deployable unit; एक या ज़्यादा containers जो network और storage share करते हैं |

### Q4. Control plane (master) के मुख्य components कौन से हैं?

- **kube-apiserver**: front door; सारा communication इसी से होता है (REST API)।
- **etcd**: consistent key-value store जिसमें पूरा cluster state रहता है।
- **kube-scheduler**: हर unscheduled Pod के लिए Node चुनता है।
- **kube-controller-manager**: controllers चलाता है (Node, ReplicaSet, Deployment, Endpoints...) जो state को reconcile करते हैं।
- **cloud-controller-manager**: cloud provider से बात करता है (load balancers, volumes, node lifecycle)।

### Q5. हर worker Node पर क्या चलता है?

- **kubelet**: agent जो देखता है कि assigned Pods के containers चल रहे हैं और healthy हैं; status API server को report करता है।
- **kube-proxy**: network rules (iptables/IPVS) बनाए रखता है ताकि Services का traffic Pods तक पहुँचे।
- **Container runtime**: containers चलाता है (containerd या CRI-O) CRI interface के ज़रिए।

### Q6. Kubernetes क्या manage नहीं करता?

- यह machines, networks या cluster infrastructure खुद **नहीं बनाता** (यह आप या managed service जैसे EKS/GKE/AKS/kops/Terraform करते हैं)।
- यह आपकी images build नहीं करता, app नहीं लिखता, और CI/CD pipeline नहीं देता।
- Kubernetes सिर्फ़ उन **Nodes के containers** को manage करता है जो आप उसे देते हैं।

### Q7. Docker और Kubernetes में क्या अंतर है?

- Docker containers को **एक host** पर build और run करता है। Kubernetes containers को **कई hosts** पर orchestrate करता है।
- Docker Compose/Swarm basic multi-container handling देते हैं; Kubernetes self-healing, autoscaling, rollouts और rich API जोड़ता है।
- दोनों एक-दूसरे के पूरक हैं: image Docker (या Buildah/Kaniko) से बनाओ, Kubernetes उसे चलाता है।

## Intermediate

### Q8. क्या Kubernetes में अब भी Docker runtime है? dockershim का क्या हुआ?

- **dockershim Kubernetes 1.24 में हटा दिया गया।** kubelet अब Docker Engine से सीधे बात नहीं करता।
- Kubernetes कोई भी **CRI**-compliant runtime इस्तेमाल करता है; **containerd** default है (CRI-O भी है)।
- Docker से बनी images OCI images हैं और **अब भी बिल्कुल चलती हैं**; सिर्फ़ Node पर Docker-as-runtime गया है।
- Node पर containers देखने के लिए `crictl` इस्तेमाल करें (`docker ps` नहीं)।

### Q9. etcd क्या है और यह critical क्यों है?

- एक distributed, consistent key-value store (Raft consensus) जिसमें **सारा** cluster data रहता है: objects, config, Secrets।
- सिर्फ़ API server ही etcd से बात करता है।
- etcd खो गया तो cluster state खो गया, इसलिए **backup लें** (`etcdctl snapshot save`) और HA के लिए 3 या 5 members चलाएँ।
- Secrets default रूप से सिर्फ़ base64-encoded होते हैं; **encryption at rest** enable करें।

### Q10. `kubectl apply -f deploy.yaml` चलाने पर क्या होता है?

1. kubectl kubeconfig पढ़ता है, authenticate करता है, और request **API server** को भेजता है।
2. API server authentication, authorization (RBAC), admission control, validation करता है; फिर object को **etcd** में store करता है।
3. **Deployment controller** नया Deployment देखता है और **ReplicaSet** बनाता है; ReplicaSet controller **Pod** objects बनाता है (अभी Node assign नहीं)।
4. **Scheduler** unscheduled Pods देखता है, Node चुनता है (filtering और scoring), और API server के ज़रिए `nodeName` लिख देता है।
5. उस Node का **kubelet** देखता है कि Pod उसके लिए assign हुआ है, runtime (containerd) से image pull करवाता है और containers start करता है, networking (CNI) और volumes set करता है।
6. kubelet Pod का status वापस API server को report करता है।

### Q11. Reconciliation (control) loop क्या है?

- Controller API server को watch करता है, **desired state** को **current state** से compare करता है।
- अगर अलग हैं तो action लेता है (Pods create/delete आदि) जब तक match न हो जाए, फिर watch करता रहता है।
- इसीलिए हाथ से मारे गए Pods दोबारा बन जाते हैं और Kubernetes **declarative** और self-healing कहलाता है।

### Q12. Scheduler Node कैसे चुनता है?

- **Filtering**: उन Nodes को हटाता है जो Pod नहीं चला सकते (CPU/memory requests कम, taint बिना toleration, nodeSelector/affinity mismatch, ports, volumes)।
- **Scoring**: बचे Nodes को rank करता है (spread, resource balance, affinity preferences) और सबसे अच्छा चुनता है।
- इसे प्रभावित करने के लिए `nodeSelector`, affinity/anti-affinity, taints/tolerations, topology spread constraints इस्तेमाल करें।

### Q13. kubelet की भूमिका क्या है? क्या यह Pod है?

- kubelet API server से अपने Node के assigned Pods देखता है और runtime को spec के अनुसार चलाता है।
- Liveness/readiness/startup probes चलाता है और Node व Pod status report करता है।
- यह host पर **systemd service** के रूप में चलता है, Pod नहीं (kubeadm में control plane components **static Pods** के रूप में `/etc/kubernetes/manifests` से चलते हैं)।

### Q14. Kubernetes vs Docker Swarm vs AWS ECS?

| Feature | Kubernetes | Docker Swarm | AWS ECS |
| ------- | ---------- | ------------ | ------- |
| Portability | Any cloud / on-prem | Any | AWS only |
| Complexity | High, very powerful | Low | Low-medium |
| Ecosystem | Huge (Helm, operators, CRDs) | Small | AWS integrated |
| Autoscaling | HPA, VPA, Cluster Autoscaler | Limited | Service autoscaling |
| Config format | YAML manifests | Compose files | Task definitions |

- सरल AWS-only ज़रूरतों के लिए ECS, portability और ecosystem के लिए Kubernetes। Swarm अब ज़्यादातर legacy है।

### Q15. Cluster set up करने के आम तरीके कौन से हैं?

- **Local/learning**: minikube, kind, Docker Desktop, k3s।
- **Self-managed**: kubeadm, kops, kubespray।
- **Managed**: EKS (AWS), GKE (Google), AKS (Azure)। Provider control plane चलाता है; आप worker Nodes manage करते हैं (या Fargate/Autopilot इस्तेमाल करें)।

## Advanced / Scenario-based

### Q16. EKS जैसी managed service में कौन क्या manage करता है?

- Provider: control plane (API server, etcd, scheduler, controller-manager), उसका HA और upgrades।
- आप: worker Nodes (managed node groups या self-managed), networking (VPC CNI), IAM/RBAC, add-ons, workloads, और Node OS/version upgrades।
- आप control plane में SSH नहीं कर सकते और etcd को सीधे नहीं छू सकते।

### Q17. Control plane down हो जाए तो क्या running apps बंद हो जाते हैं?

- Existing Pods **चलते रहते हैं**; containers ज़िंदा रखने के लिए kubelet और runtime को control plane की ज़रूरत नहीं होती।
- लेकिन आप कुछ create/update/scale नहीं कर सकते, नए Pods schedule नहीं होते, fail हुए Pods replace नहीं होते, और Services के endpoints update होना बंद हो जाते हैं।
- इसीलिए HA control plane: load balancer के पीछे multiple API servers और 3/5-member etcd।

### Q18. एक Node `NotReady` हो गया। क्या होता है और कैसे investigate करेंगे?

- Node controller grace period (लगभग 40s) के बाद Node को `NotReady` mark करता है, और default tolerations के ज़रिए ~5 min बाद Pods को **evict** करता है; controllers उन्हें दूसरे Nodes पर recreate करते हैं।
- Investigate:
```bash
kubectl get nodes
kubectl describe node <node>          # Conditions, events, pressure
ssh <node>; systemctl status kubelet; journalctl -u kubelet -n 100
```
- Common causes: kubelet stopped, disk/memory pressure, network partition, CNI failure, runtime down।

### Q19. एक Pod `Pending` में अटका है। Troubleshoot कैसे करेंगे?

```bash
kubectl describe pod <pod>     # read Events at the bottom
```
- `Insufficient cpu/memory`: Pod requests free capacity से ज़्यादा हैं; Nodes बढ़ाएँ या requests घटाएँ।
- `node(s) had untolerated taint` या nodeSelector/affinity mismatch।
- `unbound PersistentVolumeClaim`: PV नहीं है या StorageClass की समस्या।
- कोई Node ही नहीं है या scheduler चल नहीं रहा।

### Q20. कम से कम downtime के साथ Kubernetes cluster upgrade कैसे करेंगे?

- **एक बार में एक minor version** upgrade करें (जैसे 1.29 से 1.30); पहले control plane, फिर Nodes (version skew policy)।
- हर Node के लिए: `kubectl cordon`, `kubectl drain --ignore-daemonsets --delete-emptydir-data`, kubelet/runtime upgrade, `kubectl uncordon`।
- **PodDisruptionBudgets** और multiple replicas इस्तेमाल करें ताकि drain से apps down न हों।
- पहले etcd का backup लें। Managed services में rolling node-group upgrades या blue/green node groups इस्तेमाल करें।
