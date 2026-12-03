# Key Kubernetes Terminology

Har woh term jo aapko docs, YAML files, `kubectl` output aur interviews mein milega, topic ke hisaab se group kiya hua. Har term ka ek line ka meaning aur ek example diya hai.

**Contents**

1. [Cluster aur infrastructure](#1-cluster-aur-infrastructure)
2. [Control plane ke components](#2-control-plane-ke-components)
3. [Node components aur plugins](#3-node-components-aur-plugins)
4. [Workloads](#4-workloads)
5. [Networking](#5-networking)
6. [Storage](#6-storage)
7. [Configuration aur security](#7-configuration-aur-security)
8. [Scheduling aur resources](#8-scheduling-aur-resources)
9. [Health, lifecycle aur Pod status](#9-health-lifecycle-aur-pod-status)
10. [Objects aur API concepts](#10-objects-aur-api-concepts)
11. [Tools aur ecosystem](#11-tools-aur-ecosystem)

---

## 1. Cluster aur infrastructure

| Term | Iska matlab | Example |
| ---- | ----------- | ------- |
| **Cluster** | Machines (nodes) ka ek set jise Kubernetes ek single system ki tarah manage karta hai | One EKS cluster for production |
| **Node** | Cluster ki ek machine (VM ya physical server) | An EC2 instance |
| **Control plane** | Cluster ka "brain": woh components jo state store karte hain aur decisions lete hain (pehle ise "master node" kehte the) | Managed by AWS in EKS |
| **Worker node** | Woh node jo aapke application Pods run karta hai | `kubectl get nodes` |
| **Node group / node pool** | Ek jaisi worker nodes ka group, jo saath mein scale hota hai | EKS managed node group of `t3.medium` |
| **Namespace** | Cluster ke andar ek virtual cluster, teams, apps ya environments ko alag rakhne ke liye | `kubectl get pods -n dev` |
| **kubeconfig** | Ek file (`~/.kube/config`) jisme `kubectl` ke liye clusters, users aur credentials hote hain | `aws eks update-kubeconfig …` writes it |
| **Context** | kubeconfig mein ek naam wala cluster + user + namespace ka combination | `kubectl config use-context prod` |
| **Managed Kubernetes** | Cloud provider aapke liye control plane chalata hai | EKS, AKS, GKE |
| **High availability (HA)** | Control plane aur apps kai nodes/AZs par failaye jate hain taaki ek failure se outage na ho | 3 control-plane nodes across 3 AZs |

---

## 2. Control plane ke components

| Term | Iska matlab | Example |
| ---- | ----------- | ------- |
| **kube-apiserver** | Cluster ka front door. Har request (kubectl, kubelets, controllers) isi se hokar jati hai | `kubectl apply` sends HTTPS calls to it |
| **etcd** | Consistent key-value database jisme poore cluster ki state store hoti hai | Back it up: losing etcd means losing the cluster config |
| **kube-scheduler** | Decide karta hai ki har naya Pod kis node par chalega, resources aur rules ke basis par | Pod `Pending` until scheduled |
| **kube-controller-manager** | Control loops chalata hai jo actual state ko desired state ki taraf le jate hain | ReplicaSet controller recreates deleted Pods |
| **cloud-controller-manager** | Cloud API se baat karta hai: load balancers, volumes, node info | Creates an AWS ELB for a `LoadBalancer` Service |
| **Controller** | Ek loop jo objects ko watch karta hai aur difference ko fix karne ke liye action leta hai | Deployment, Node, Job controllers |
| **Reconciliation loop** | Observe karo → desired state se compare karo → action lo → repeat | Why K8s "self-heals" |

---

## 3. Node components aur plugins

| Term | Iska matlab | Example |
| ---- | ----------- | ------- |
| **kubelet** | Har node par chalne wala agent: apne ko assign hue Pods start karta hai aur unki health report karta hai | Restarts a crashed container |
| **kube-proxy** | Network rules (iptables/IPVS) program karta hai taaki Service IPs Pods tak pahunch sakein | Runs as a DaemonSet |
| **Container runtime** | Woh software jo actually images pull karta hai aur containers run karta hai | containerd, CRI-O |
| **CRI** (Container Runtime Interface) | kubelet aur runtime ke beech ka standard API | Why Docker Engine was dropped (dockershim removed in 1.24) |
| **CNI** (Container Network Interface) | Plugin standard jo Pods ko IPs deta hai aur unhe connect karta hai | AWS VPC CNI, Calico, Cilium |
| **CSI** (Container Storage Interface) | Storage drivers ke liye plugin standard | EBS CSI driver, EFS CSI driver |
| **Add-on** | Cluster ke upar install kiya gaya extra component | CoreDNS, metrics-server, VPC CNI |

---

## 4. Workloads

| Term | Iska matlab | Example |
| ---- | ----------- | ------- |
| **Pod** | Sabse chhota deployable unit: ek ya zyada containers jo network (localhost) aur volumes share karte hain | One Pod = one app instance |
| **Container** | Pod ke andar image ka ek running instance | `nginx:1.27` |
| **Image** | Packaged app + dependencies, jo registry se pull hota hai | `123.dkr.ecr…/task-api:3f9c2ab` |
| **Init container** | App containers start hone se pehle chalta hai aur complete hone tak run hota hai | Wait for DB, run migrations |
| **Sidecar container** | Same Pod mein app ke bagal mein chalne wala helper container | Log shipper, service-mesh proxy |
| **ReplicaSet** | N identical Pods ko hamesha running rakhta hai | Created by a Deployment |
| **Deployment** | ReplicaSets ko manage karta hai: rolling updates, rollbacks, scaling, stateless apps ke liye | `kubectl rollout undo deployment/web` |
| **StatefulSet** | Aise Pods jinke naam stable hote hain (`db-0`, `db-1`) aur har ek ka apna persistent volume hota hai | Databases, Kafka |
| **DaemonSet** | Har (ya selected) node par ek Pod | Log agent, monitoring agent, kube-proxy |
| **Job** | Pods ko tab tak chalata hai jab tak ek task successfully complete na ho jaye | DB migration, batch report |
| **CronJob** | Schedule ke hisaab se Jobs banata hai | `schedule: "0 2 * * *"` nightly backup |
| **Replicas** | Kitne identical Pod copies chahiye, uski sankhya | `replicas: 3` |
| **HPA** (HorizontalPodAutoscaler) | CPU, memory ya custom metrics ke basis par Pods add/remove karta hai | 3 → 10 Pods at 70% CPU |
| **VPA** (VerticalPodAutoscaler) | Pod ke CPU/memory requests ko adjust karta hai | Right-sizing |
| **Cluster Autoscaler / Karpenter** | Jab Pods fit nahi hote tab nodes add ya remove karta hai | New EC2 node for `Pending` Pods |

---

## 5. Networking

| Term | Iska matlab | Example |
| ---- | ----------- | ------- |
| **Service** | Pods ke set ke aage ek stable virtual IP + DNS name, load balancing ke saath | `backend.default.svc.cluster.local` |
| **ClusterIP** | Default Service type, sirf cluster ke andar se reachable | Internal API, database |
| **NodePort** | Service ko har node ke ek port (30000–32767) par expose karta hai | `<node-ip>:30080` |
| **LoadBalancer** | Service type jo ek cloud load balancer banata hai | AWS ELB with a public DNS name |
| **ExternalName** | Aisi Service jo bahar ke kisi naam ka DNS alias hoti hai | `db.example.com` |
| **Headless Service** | `clusterIP: None`: DNS seedha Pod IPs return karta hai | Used with StatefulSets |
| **Endpoints / EndpointSlice** | Service ke peeche ready Pod IPs ki list | `kubectl get endpointslices` |
| **Ingress** | Services tak HTTP(S) routing rules (host/path) | `api.example.com/users` → users-service |
| **Ingress controller** | Woh component jo Ingress rules ko implement karta hai | NGINX Ingress, AWS Load Balancer Controller |
| **Gateway API** | Ingress ka naya aur zyada expressive successor | `Gateway` + `HTTPRoute` |
| **CoreDNS** | Cluster DNS server jo Service names ko resolve karta hai | `auth-service` → ClusterIP |
| **NetworkPolicy** | Pods ke beech firewall rules (aisa CNI chahiye jo ise enforce kare) | Only backend may reach the DB |
| **Port / targetPort / nodePort** | Service port / container port / har node ka port | `port: 80`, `targetPort: 3000` |
| **Service mesh** | Sidecar ya node proxies jo mTLS, retries, traffic splitting add karte hain | Istio, Linkerd |

---

## 6. Storage

| Term | Iska matlab | Example |
| ---- | ----------- | ------- |
| **Volume** | Pod ke containers mein mount hone wali storage; type ke hisaab se Pod jitni der hi jeeti hai | `volumes:` + `volumeMounts:` |
| **emptyDir** | Pod ke saath bana khali folder, Pod ke saath hi delete ho jata hai | Scratch space, cache |
| **hostPath** | Node ka ek folder mount karta hai | Single-node dev only |
| **PersistentVolume (PV)** | Cluster mein storage ka ek hissa, Pods se independent | An EBS volume |
| **PersistentVolumeClaim (PVC)** | Pod ki storage ke liye request ("mujhe 10Gi RWO do") | `claimName: data-pvc` |
| **StorageClass** | Storage ka ek type describe karta hai aur batata hai ki use demand par kaise banana hai | `gp3` EBS class |
| **Dynamic provisioning** | PVC maangta hai to PV automatically ban jata hai | PVC → new EBS volume |
| **Access modes** | RWO (ek node), ROX (kai nodes, read-only), RWX (kai nodes, read-write), RWOP (ek Pod) | EFS supports RWX |
| **Reclaim policy** | PVC delete hone ke baad PV ka kya hoga: `Retain` ya `Delete` | Keep prod data with `Retain` |
| **ConfigMap / Secret volume** | Config ya secrets ko files ki tarah mount karta hai | `/etc/config/app.yaml` |

---

## 7. Configuration aur security

| Term | Iska matlab | Example |
| ---- | ----------- | ------- |
| **ConfigMap** | Non-secret configuration, key-value pairs ke form mein | `LOG_LEVEL: info` |
| **Secret** | Sensitive data (base64-encoded, by default encrypted nahi hota) | DB password, API key |
| **Environment variables** | Containers ko pass kiya gaya config | `env:` / `envFrom:` |
| **ServiceAccount** | Pod mein chalne wale processes ki identity | Mapped to an IAM role with IRSA/Pod Identity |
| **RBAC** | Role-Based Access Control: kaun kya kar sakta hai | Devs can only `get pods` in `dev` |
| **Role / ClusterRole** | Permissions ka set: ek namespace mein / poore cluster mein | `pod-reader` |
| **RoleBinding / ClusterRoleBinding** | Role ko user, group ya ServiceAccount ko de deta hai | Bind `pod-reader` to `ci-bot` |
| **SecurityContext** | Pod/container ki security settings | `runAsNonRoot: true` |
| **Pod Security Standards** | Built-in policy levels: privileged, baseline, restricted | Namespace label `enforce: restricted` |
| **ResourceQuota** | Ek namespace mein total CPU/memory/objects ki limit lagata hai | Team `dev` max 20 CPUs |
| **LimitRange** | Namespace mein har container ke liye default aur max requests/limits | Default `256Mi` memory |
| **Admission controller** | Plugin jo requests store hone se pehle unhe validate ya change karta hai | Pod Security Admission, OPA Gatekeeper, Kyverno |

---

## 8. Scheduling aur resources

| Term | Iska matlab | Example |
| ---- | ----------- | ------- |
| **Requests** | Guaranteed CPU/memory; scheduler Pods ko place karne ke liye ise use karta hai | `cpu: 100m`, `memory: 128Mi` |
| **Limits** | Container maximum kitna use kar sakta hai (CPU throttle hota hai, memory → OOMKilled) | `memory: 256Mi` |
| **millicores (m)** | CPU ki unit: `1000m` = 1 vCPU | `250m` = quarter core |
| **QoS class** | Guaranteed / Burstable / BestEffort, yeh decide karta hai ki pehle kisko evict kiya jayega | Requests = limits → Guaranteed |
| **Taint** | Node ko mark karta hai taaki Pods usse door rahein jab tak woh tolerate na karein | GPU nodes only for GPU jobs |
| **Toleration** | Pod ko tainted node par schedule hone deta hai | `tolerations: [{key: gpu}]` |
| **nodeSelector / node affinity** | Pods ko sirf unhi nodes par chalata hai jinpar certain labels hon | `disktype: ssd` |
| **Pod affinity / anti-affinity** | Pods ko dusre Pods ke paas ya unse door place karta hai | Spread replicas across AZs |
| **Topology spread constraints** | Pods ko zones/nodes mein barabar failata hai | `maxSkew: 1` per AZ |
| **PodDisruptionBudget (PDB)** | Voluntary disruptions ke dauran kam se kam kitne Pods up rehne chahiye | `minAvailable: 2` during node upgrades |
| **PriorityClass / preemption** | Cluster full hone par important Pods kam priority wale Pods ko evict kar sakte hain | System-critical workloads |
| **Eviction** | Node ke resources khatam hone par kubelet Pods ko hata deta hai | Memory pressure |
| **Cordon / drain** | Node ko unschedulable mark karna / uske Pods ko safely dusri jagah move karna | `kubectl drain node-1 --ignore-daemonsets` |

---

## 9. Health, lifecycle aur Pod status

| Term | Iska matlab | Example |
| ---- | ----------- | ------- |
| **Liveness probe** | "Kya yeh zinda hai?" Fail hone par container restart hota hai | `httpGet /healthz` |
| **Readiness probe** | "Kya yeh traffic le sakta hai?" Fail hone par Service endpoints se hata diya jata hai | Warming caches |
| **Startup probe** | Slow-starting apps ko liveness checks shuru hone se pehle time deta hai | Legacy Java app |
| **restartPolicy** | `Always` (default), `OnFailure`, `Never` | Jobs use `OnFailure` |
| **Pod phases** | `Pending`, `Running`, `Succeeded`, `Failed`, `Unknown` | `kubectl get pods` STATUS |
| **CrashLoopBackOff** | Container baar-baar crash ho raha hai; kubelet har restart ke beech zyada der wait karta hai | `kubectl logs --previous` |
| **ImagePullBackOff / ErrImagePull** | Image pull nahi ho pa rahi (galat name/tag, access nahi) | Check registry auth |
| **OOMKilled** | Container ne apni memory limit cross kar di aur kill ho gaya | Raise limit or fix leak |
| **Pending** | Pod abhi tak schedule nahi hua (koi node fit nahi, PVC bound nahi) | `kubectl describe pod` → Events |
| **Rolling update** | Pods ko dheere-dheere replace karna taaki app available rahe | `maxSurge: 1`, `maxUnavailable: 0` |
| **Rollback** | Pichhle ReplicaSet revision par wapas jana | `kubectl rollout undo` |
| **Graceful termination** | SIGTERM → `terminationGracePeriodSeconds` (30s) wait → SIGKILL | Finish in-flight requests |
| **Self-healing** | K8s fail hue Pods ko automatically restart, replace aur reschedule karta hai | Node dies → Pods move |

---

## 10. Objects aur API concepts

| Term | Iska matlab | Example |
| ---- | ----------- | ------- |
| **Object / resource** | API mein koi bhi persistent entity | Pod, Service, Deployment |
| **Manifest** | YAML/JSON file jo objects ko describe karti hai | `deployment.yaml` |
| **apiVersion / kind** | API group+version aur object ka type | `apps/v1`, `Deployment` |
| **metadata** | Name, namespace, labels, annotations | `name: web` |
| **spec** | Desired state jo aap likhte ho | `replicas: 3` |
| **status** | Actual state jo Kubernetes report karta hai | `readyReplicas: 3` |
| **Desired state** | Jo aapne declare kiya; controllers reality ko usse match karate hain | Declarative model |
| **Declarative vs imperative** | End state describe karo (`apply -f`) vs commands do (`create`, `scale`) | Use declarative + Git |
| **Labels** | Key-value tags jo objects ko group aur select karne ke kaam aate hain | `app: web`, `tier: backend` |
| **Selectors** | Labels par queries jo objects ko aapas mein connect karti hain | Service `selector: {app: web}` |
| **Annotations** | Tools ke liye non-identifying metadata | `alb.ingress.kubernetes.io/scheme` |
| **Owner reference** | Child ko uske parent se link karta hai, garbage collection ke liye | Pod → ReplicaSet → Deployment |
| **Finalizer** | Cleanup khatam hone tak deletion ko block karta hai | PVC protection |
| **CRD** (CustomResourceDefinition) | API mein aapke apne object types add karta hai | `Certificate` from cert-manager |
| **Operator** | Controller + CRDs jo complex software chalane ko automate karte hain | Prometheus Operator, database operators |
| **Events** | Object ke saath kya hua, uske short-lived records | `kubectl get events --sort-by=.lastTimestamp` |

---

## 11. Tools aur ecosystem

| Term | Iska matlab | Example |
| ---- | ----------- | ------- |
| **kubectl** | API server se baat karne ka official CLI | `kubectl get pods -o wide` |
| **Minikube / kind / k3d** | Learning aur CI ke liye local single- ya multi-node clusters | `minikube start` |
| **Helm / chart** | Kubernetes ka package manager / templated manifests ka ek package | `helm install ingress-nginx …` |
| **Kustomize** | Alag-alag environments ke liye template-free overlays (kubectl mein built-in) | `kubectl apply -k overlays/prod` |
| **GitOps / Argo CD / Flux** | Git source of truth hota hai; cluster ke andar ka agent use sync karta hai | Merge to Git = deploy |
| **eksctl** | EKS clusters banane aur manage karne ka CLI | `eksctl create cluster -f cluster.yaml` |
| **metrics-server** | `kubectl top` aur HPA ke liye CPU/memory usage collect karta hai | `kubectl top pods` |
| **Prometheus / Grafana** | Metrics collection aur dashboards | Alert on high error rate |
| **k9s / Lens** | Clusters ke liye terminal / desktop UIs | Fast troubleshooting |
| **Container registry** | Images ko store karti hai | Docker Hub, Amazon ECR, GHCR |
| **CNCF** | Cloud Native Computing Foundation, Kubernetes aur uske ecosystem ka ghar | CKA / CKAD certifications |
