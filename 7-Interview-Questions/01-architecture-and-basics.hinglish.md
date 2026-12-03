# Interview Questions: Kubernetes Architecture and Basics

Yeh questions batate hain ki Kubernetes kyun use hota hai, cluster kaise bana hota hai, aur `kubectl apply` chalane par andar kya hota hai.

## Beginner

### Q1. Kubernetes kyun chahiye? Manual container deployment mein kya problems hain?

- Container crash ho jaye to koi automatically restart nahi karta.
- Traffic badhe to zyada containers chahiye; traffic kam ho to paisa waste. Manual scaling slow hai.
- Bahut saare containers aur machines ke beech built-in load balancing aur service discovery nahi hoti.
- Naya version bina downtime ke rollout karna aur rollback karna haath se mushkil hai.
- Kubernetes (K8s) yeh sab automate karta hai: self-healing, scaling, load balancing, rollout/rollback, aur kai machines par scheduling.

### Q2. Kubernetes kya hai?

- Ek open-source **container orchestration** platform (Google ne banaya, ab CNCF ke under hai).
- Aap YAML mein **desired state** batate ho (jaise "is image ki 3 replicas"); Kubernetes lagatar koshish karta hai ki **actual state** wahi ban jaye.
- Yeh ek platform hai jo machines ke **cluster** par containerized apps chalata aur manage karta hai.

### Q3. Cluster, Node aur Pod kya hote hain?

| Term | Matlab |
| ---- | ------- |
| **Cluster** | Control plane + kuch worker Nodes |
| **Node** | Ek machine (VM ya physical) jo workloads chalati hai |
| **Pod** | Sabse chhoti deployable unit; ek ya zyada containers jo network aur storage share karte hain |

### Q4. Control plane (master) ke main components kya hain?

- **kube-apiserver**: front door; sab communication isi se hota hai (REST API).
- **etcd**: consistent key-value store jisme poora cluster state hota hai.
- **kube-scheduler**: har unscheduled Pod ke liye Node choose karta hai.
- **kube-controller-manager**: controllers chalata hai (Node, ReplicaSet, Deployment, Endpoints...) jo state ko reconcile karte hain.
- **cloud-controller-manager**: cloud provider se baat karta hai (load balancers, volumes, node lifecycle).

### Q5. Har worker Node par kya chalta hai?

- **kubelet**: agent jo dekhta hai ki assigned Pods ke containers chal rahe hain aur healthy hain; status API server ko report karta hai.
- **kube-proxy**: network rules (iptables/IPVS) maintain karta hai taaki Services ka traffic Pods tak pahunche.
- **Container runtime**: containers chalata hai (containerd ya CRI-O) CRI interface ke through.

### Q6. Kubernetes kya manage NAHI karta?

- Yeh machines, networks ya cluster infrastructure khud **create nahi karta** (yeh aap ya managed service jaise EKS/GKE/AKS/kops/Terraform karte hain).
- Yeh aapki images build nahi karta, app nahi likhta, aur CI/CD pipeline nahi deta.
- Kubernetes sirf un **Nodes ke containers** ko manage karta hai jo aap usse dete ho.

### Q7. Docker aur Kubernetes mein kya difference hai?

- Docker containers ko **ek host** par build aur run karta hai. Kubernetes containers ko **kai hosts** par orchestrate karta hai.
- Docker Compose/Swarm basic multi-container handling dete hain; Kubernetes self-healing, autoscaling, rollouts aur rich API add karta hai.
- Dono complementary hain: image Docker (ya Buildah/Kaniko) se banao, Kubernetes usse chalata hai.

## Intermediate

### Q8. Kya Kubernetes mein ab bhi Docker runtime hai? dockershim ka kya hua?

- **dockershim Kubernetes 1.24 mein remove ho gaya.** kubelet ab Docker Engine se directly baat nahi karta.
- Kubernetes koi bhi **CRI**-compliant runtime use karta hai; **containerd** default hai (CRI-O bhi hai).
- Docker se bani images OCI images hain aur **ab bhi bilkul chalti hain**; sirf Node par Docker-as-runtime gaya hai.
- Node par containers dekhne ke liye `crictl` use karo (`docker ps` nahi).

### Q9. etcd kya hai aur yeh critical kyun hai?

- Ek distributed, consistent key-value store (Raft consensus) jisme **saara** cluster data hota hai: objects, config, Secrets.
- Sirf API server hi etcd se baat karta hai.
- etcd lost to cluster state lost, isliye **backup lo** (`etcdctl snapshot save`) aur HA ke liye 3 ya 5 members chalao.
- Secrets default mein sirf base64-encoded hote hain; **encryption at rest** enable karo.

### Q10. `kubectl apply -f deploy.yaml` chalane par kya hota hai?

1. kubectl kubeconfig padhta hai, authenticate karta hai, aur request **API server** ko bhejta hai.
2. API server authentication, authorization (RBAC), admission control, validation karta hai; phir object ko **etcd** mein store karta hai.
3. **Deployment controller** naya Deployment dekhta hai aur **ReplicaSet** banata hai; ReplicaSet controller **Pod** objects banata hai (abhi Node assign nahi).
4. **Scheduler** unscheduled Pods dekhta hai, Node choose karta hai (filtering aur scoring), aur API server ke through `nodeName` likh deta hai.
5. Us Node ka **kubelet** dekhta hai ki Pod uske liye assign hua hai, runtime (containerd) se image pull karwata hai aur containers start karta hai, networking (CNI) aur volumes set karta hai.
6. kubelet Pod ka status wapas API server ko report karta hai.

### Q11. Reconciliation (control) loop kya hai?

- Controller API server ko watch karta hai, **desired state** ko **current state** se compare karta hai.
- Agar alag hain to action leta hai (Pods create/delete etc.) jab tak match na ho jaye, phir watch karta rehta hai.
- Isiliye haath se maare gaye Pods dobara ban jaate hain aur Kubernetes **declarative** aur self-healing kehlata hai.

### Q12. Scheduler Node kaise choose karta hai?

- **Filtering**: un Nodes ko hatata hai jo Pod nahi chala sakte (CPU/memory requests kam, taint bina toleration, nodeSelector/affinity mismatch, ports, volumes).
- **Scoring**: bache hue Nodes ko rank karta hai (spread, resource balance, affinity preferences) aur best pick karta hai.
- Ise influence karne ke liye `nodeSelector`, affinity/anti-affinity, taints/tolerations, topology spread constraints use karo.

### Q13. kubelet ka role kya hai? Kya yeh Pod hai?

- kubelet API server se apne Node ke assigned Pods dekhta hai aur runtime ko spec ke hisaab se chalata hai.
- Liveness/readiness/startup probes chalata hai aur Node aur Pod status report karta hai.
- Yeh host par **systemd service** ke roop mein chalta hai, Pod nahi (kubeadm mein control plane components **static Pods** ke roop mein `/etc/kubernetes/manifests` se chalte hain).

### Q14. Kubernetes vs Docker Swarm vs AWS ECS?

| Feature | Kubernetes | Docker Swarm | AWS ECS |
| ------- | ---------- | ------------ | ------- |
| Portability | Any cloud / on-prem | Any | AWS only |
| Complexity | High, very powerful | Low | Low-medium |
| Ecosystem | Huge (Helm, operators, CRDs) | Small | AWS integrated |
| Autoscaling | HPA, VPA, Cluster Autoscaler | Limited | Service autoscaling |
| Config format | YAML manifests | Compose files | Task definitions |

- Simple AWS-only kaam ke liye ECS, portability aur ecosystem ke liye Kubernetes. Swarm ab zyadatar legacy hai.

### Q15. Cluster set up karne ke common tareeke kaun se hain?

- **Local/learning**: minikube, kind, Docker Desktop, k3s.
- **Self-managed**: kubeadm, kops, kubespray.
- **Managed**: EKS (AWS), GKE (Google), AKS (Azure). Provider control plane chalata hai; aap worker Nodes manage karte ho (ya Fargate/Autopilot use karo).

## Advanced / Scenario-based

### Q16. EKS jaisi managed service mein kaun kya manage karta hai?

- Provider: control plane (API server, etcd, scheduler, controller-manager), uska HA aur upgrades.
- Aap: worker Nodes (managed node groups ya self-managed), networking (VPC CNI), IAM/RBAC, add-ons, workloads, aur Node OS/version upgrades.
- Aap control plane mein SSH nahi kar sakte aur etcd ko directly touch nahi kar sakte.

### Q17. Control plane down ho jaye to kya running apps band ho jaate hain?

- Existing Pods **chalte rehte hain**; containers zinda rakhne ke liye kubelet aur runtime ko control plane ki zaroorat nahi hoti.
- Lekin aap kuch create/update/scale nahi kar sakte, naye Pods schedule nahi hote, fail hue Pods replace nahi hote, aur Services ke endpoints update hona band ho jaate hain.
- Isiliye HA control plane: load balancer ke peeche multiple API servers aur 3/5-member etcd.

### Q18. Ek Node `NotReady` ho gaya. Kya hota hai aur kaise investigate karoge?

- Node controller grace period (lagbhag 40s) ke baad Node ko `NotReady` mark karta hai, aur default tolerations ke through ~5 min baad Pods ko **evict** karta hai; controllers unhe doosre Nodes par recreate karte hain.
- Investigate:
```bash
kubectl get nodes
kubectl describe node <node>          # Conditions, events, pressure
ssh <node>; systemctl status kubelet; journalctl -u kubelet -n 100
```
- Common causes: kubelet stopped, disk/memory pressure, network partition, CNI failure, runtime down.

### Q19. Ek Pod `Pending` mein atka hai. Troubleshoot kaise karoge?

```bash
kubectl describe pod <pod>     # read Events at the bottom
```
- `Insufficient cpu/memory`: Pod requests free capacity se zyada hain; Nodes badhao ya requests kam karo.
- `node(s) had untolerated taint` ya nodeSelector/affinity mismatch.
- `unbound PersistentVolumeClaim`: PV nahi hai ya StorageClass problem.
- Koi Node hi nahi hai ya scheduler chal nahi raha.

### Q20. Kam se kam downtime ke saath Kubernetes cluster upgrade kaise karoge?

- **Ek baar mein ek minor version** upgrade karo (jaise 1.29 se 1.30); pehle control plane, phir Nodes (version skew policy).
- Har Node ke liye: `kubectl cordon`, `kubectl drain --ignore-daemonsets --delete-emptydir-data`, kubelet/runtime upgrade, `kubectl uncordon`.
- **PodDisruptionBudgets** aur multiple replicas use karo taaki drain se apps down na hon.
- Pehle etcd backup lo. Managed services mein rolling node-group upgrades ya blue/green node groups use karo.
