# Key Kubernetes Terminology

वे सभी terms जो आपको docs, YAML files, `kubectl` output और interviews में मिलेंगे, topic के हिसाब से group किए हुए। हर term का एक लाइन में मतलब और एक example दिया गया है।

**विषय-सूची**

1. [क्लस्टर और इन्फ्रास्ट्रक्चर](#1-क्लस्टर-और-इन्फ्रास्ट्रक्चर)
2. [Control plane के components](#2-control-plane-के-components)
3. [Node components और plugins](#3-node-components-और-plugins)
4. [Workloads](#4-workloads)
5. [Networking](#5-networking)
6. [Storage](#6-storage)
7. [Configuration और security](#7-configuration-और-security)
8. [Scheduling और resources](#8-scheduling-और-resources)
9. [Health, lifecycle और Pod status](#9-health-lifecycle-और-pod-status)
10. [Objects और API concepts](#10-objects-और-api-concepts)
11. [Tools और ecosystem](#11-tools-और-ecosystem)

---

## 1. क्लस्टर और इन्फ्रास्ट्रक्चर

| शब्द | इसका मतलब | Example |
| ---- | --------- | ------- |
| **Cluster** | Machines (nodes) का एक set जिसे Kubernetes एक single system की तरह manage करता है | One EKS cluster for production |
| **Node** | Cluster की एक machine (VM या physical server) | An EC2 instance |
| **Control plane** | Cluster का "brain": वे components जो state store करते हैं और decisions लेते हैं (पहले इसे "master node" कहते थे) | Managed by AWS in EKS |
| **Worker node** | वह node जो आपके application Pods चलाता है | `kubectl get nodes` |
| **Node group / node pool** | एक जैसे worker nodes का group, जो साथ में scale होता है | EKS managed node group of `t3.medium` |
| **Namespace** | Cluster के अंदर एक virtual cluster, teams, apps या environments को अलग रखने के लिए | `kubectl get pods -n dev` |
| **kubeconfig** | एक file (`~/.kube/config`) जिसमें `kubectl` के लिए clusters, users और credentials होते हैं | `aws eks update-kubeconfig …` writes it |
| **Context** | kubeconfig में एक नाम वाला cluster + user + namespace का combination | `kubectl config use-context prod` |
| **Managed Kubernetes** | Cloud provider आपके लिए control plane चलाता है | EKS, AKS, GKE |
| **High availability (HA)** | Control plane और apps कई nodes/AZs पर फैलाए जाते हैं ताकि एक failure से outage न हो | 3 control-plane nodes across 3 AZs |

---

## 2. Control plane के components

| शब्द | इसका मतलब | Example |
| ---- | --------- | ------- |
| **kube-apiserver** | Cluster का front door। हर request (kubectl, kubelets, controllers) इसी से होकर जाती है | `kubectl apply` sends HTTPS calls to it |
| **etcd** | Consistent key-value database जिसमें पूरे cluster की state store होती है | Back it up: losing etcd means losing the cluster config |
| **kube-scheduler** | Resources और rules के आधार पर तय करता है कि हर नया Pod किस node पर चलेगा | Pod `Pending` until scheduled |
| **kube-controller-manager** | Control loops चलाता है जो actual state को desired state की ओर ले जाते हैं | ReplicaSet controller recreates deleted Pods |
| **cloud-controller-manager** | Cloud API से बात करता है: load balancers, volumes, node info | Creates an AWS ELB for a `LoadBalancer` Service |
| **Controller** | एक loop जो objects को watch करता है और अंतर ठीक करने के लिए action लेता है | Deployment, Node, Job controllers |
| **Reconciliation loop** | Observe करो → desired state से compare करो → action लो → repeat | Why K8s "self-heals" |

---

## 3. Node components और plugins

| शब्द | इसका मतलब | Example |
| ---- | --------- | ------- |
| **kubelet** | हर node पर चलने वाला agent: अपने को assign हुए Pods start करता है और उनकी health report करता है | Restarts a crashed container |
| **kube-proxy** | Network rules (iptables/IPVS) program करता है ताकि Service IPs Pods तक पहुँच सकें | Runs as a DaemonSet |
| **Container runtime** | वह software जो असल में images pull करता है और containers चलाता है | containerd, CRI-O |
| **CRI** (Container Runtime Interface) | kubelet और runtime के बीच का standard API | Why Docker Engine was dropped (dockershim removed in 1.24) |
| **CNI** (Container Network Interface) | Plugin standard जो Pods को IPs देता है और उन्हें connect करता है | AWS VPC CNI, Calico, Cilium |
| **CSI** (Container Storage Interface) | Storage drivers के लिए plugin standard | EBS CSI driver, EFS CSI driver |
| **Add-on** | Cluster के ऊपर install किया गया extra component | CoreDNS, metrics-server, VPC CNI |

---

## 4. Workloads

| शब्द | इसका मतलब | Example |
| ---- | --------- | ------- |
| **Pod** | सबसे छोटी deployable unit: एक या ज़्यादा containers जो network (localhost) और volumes share करते हैं | One Pod = one app instance |
| **Container** | Pod के अंदर image का एक running instance | `nginx:1.27` |
| **Image** | Packaged app + dependencies, जो registry से pull होती है | `123.dkr.ecr…/task-api:3f9c2ab` |
| **Init container** | App containers start होने से पहले चलता है और complete होने तक run होता है | Wait for DB, run migrations |
| **Sidecar container** | Same Pod में app के बगल में चलने वाला helper container | Log shipper, service-mesh proxy |
| **ReplicaSet** | N identical Pods को हमेशा running रखता है | Created by a Deployment |
| **Deployment** | ReplicaSets को manage करता है: rolling updates, rollbacks, scaling, stateless apps के लिए | `kubectl rollout undo deployment/web` |
| **StatefulSet** | ऐसे Pods जिनके नाम stable होते हैं (`db-0`, `db-1`) और हर एक का अपना persistent volume होता है | Databases, Kafka |
| **DaemonSet** | हर (या selected) node पर एक Pod | Log agent, monitoring agent, kube-proxy |
| **Job** | Pods को तब तक चलाता है जब तक एक task successfully complete न हो जाए | DB migration, batch report |
| **CronJob** | Schedule के हिसाब से Jobs बनाता है | `schedule: "0 2 * * *"` nightly backup |
| **Replicas** | कितनी identical Pod copies चाहिए, उसकी संख्या | `replicas: 3` |
| **HPA** (HorizontalPodAutoscaler) | CPU, memory या custom metrics के आधार पर Pods add/remove करता है | 3 → 10 Pods at 70% CPU |
| **VPA** (VerticalPodAutoscaler) | Pod के CPU/memory requests को adjust करता है | Right-sizing |
| **Cluster Autoscaler / Karpenter** | जब Pods fit नहीं होते तब nodes add या remove करता है | New EC2 node for `Pending` Pods |

---

## 5. Networking

| शब्द | इसका मतलब | Example |
| ---- | --------- | ------- |
| **Service** | Pods के set के आगे एक stable virtual IP + DNS name, load balancing के साथ | `backend.default.svc.cluster.local` |
| **ClusterIP** | Default Service type, सिर्फ़ cluster के अंदर से reachable | Internal API, database |
| **NodePort** | Service को हर node के एक port (30000–32767) पर expose करता है | `<node-ip>:30080` |
| **LoadBalancer** | Service type जो एक cloud load balancer बनाता है | AWS ELB with a public DNS name |
| **ExternalName** | ऐसी Service जो बाहर के किसी नाम का DNS alias होती है | `db.example.com` |
| **Headless Service** | `clusterIP: None`: DNS सीधे Pod IPs return करता है | Used with StatefulSets |
| **Endpoints / EndpointSlice** | Service के पीछे ready Pod IPs की list | `kubectl get endpointslices` |
| **Ingress** | Services तक HTTP(S) routing rules (host/path) | `api.example.com/users` → users-service |
| **Ingress controller** | वह component जो Ingress rules को implement करता है | NGINX Ingress, AWS Load Balancer Controller |
| **Gateway API** | Ingress का नया और ज़्यादा expressive successor | `Gateway` + `HTTPRoute` |
| **CoreDNS** | Cluster DNS server जो Service names को resolve करता है | `auth-service` → ClusterIP |
| **NetworkPolicy** | Pods के बीच firewall rules (ऐसा CNI चाहिए जो इन्हें enforce करे) | Only backend may reach the DB |
| **Port / targetPort / nodePort** | Service port / container port / हर node का port | `port: 80`, `targetPort: 3000` |
| **Service mesh** | Sidecar या node proxies जो mTLS, retries, traffic splitting जोड़ते हैं | Istio, Linkerd |

---

## 6. Storage

| शब्द | इसका मतलब | Example |
| ---- | --------- | ------- |
| **Volume** | Pod के containers में mount होने वाली storage; type के हिसाब से Pod जितनी देर ही जीती है | `volumes:` + `volumeMounts:` |
| **emptyDir** | Pod के साथ बना खाली folder, Pod के साथ ही delete हो जाता है | Scratch space, cache |
| **hostPath** | Node का एक folder mount करता है | Single-node dev only |
| **PersistentVolume (PV)** | Cluster में storage का एक हिस्सा, Pods से independent | An EBS volume |
| **PersistentVolumeClaim (PVC)** | Pod की storage के लिए request ("मुझे 10Gi RWO दो") | `claimName: data-pvc` |
| **StorageClass** | Storage का एक type describe करता है और बताता है कि उसे demand पर कैसे बनाना है | `gp3` EBS class |
| **Dynamic provisioning** | PVC माँगता है तो PV अपने-आप बन जाता है | PVC → new EBS volume |
| **Access modes** | RWO (एक node), ROX (कई nodes, read-only), RWX (कई nodes, read-write), RWOP (एक Pod) | EFS supports RWX |
| **Reclaim policy** | PVC delete होने के बाद PV का क्या होगा: `Retain` या `Delete` | Keep prod data with `Retain` |
| **ConfigMap / Secret volume** | Config या secrets को files की तरह mount करता है | `/etc/config/app.yaml` |

---

## 7. Configuration और security

| शब्द | इसका मतलब | Example |
| ---- | --------- | ------- |
| **ConfigMap** | Non-secret configuration, key-value pairs के रूप में | `LOG_LEVEL: info` |
| **Secret** | Sensitive data (base64-encoded, by default encrypted नहीं होता) | DB password, API key |
| **Environment variables** | Containers को pass किया गया config | `env:` / `envFrom:` |
| **ServiceAccount** | Pod में चलने वाले processes की identity | Mapped to an IAM role with IRSA/Pod Identity |
| **RBAC** | Role-Based Access Control: कौन क्या कर सकता है | Devs can only `get pods` in `dev` |
| **Role / ClusterRole** | Permissions का set: एक namespace में / पूरे cluster में | `pod-reader` |
| **RoleBinding / ClusterRoleBinding** | Role को user, group या ServiceAccount को दे देता है | Bind `pod-reader` to `ci-bot` |
| **SecurityContext** | Pod/container की security settings | `runAsNonRoot: true` |
| **Pod Security Standards** | Built-in policy levels: privileged, baseline, restricted | Namespace label `enforce: restricted` |
| **ResourceQuota** | एक namespace में total CPU/memory/objects की limit लगाता है | Team `dev` max 20 CPUs |
| **LimitRange** | Namespace में हर container के लिए default और max requests/limits | Default `256Mi` memory |
| **Admission controller** | Plugin जो requests store होने से पहले उन्हें validate या change करता है | Pod Security Admission, OPA Gatekeeper, Kyverno |

---

## 8. Scheduling और resources

| शब्द | इसका मतलब | Example |
| ---- | --------- | ------- |
| **Requests** | Guaranteed CPU/memory; scheduler Pods को place करने के लिए इसे use करता है | `cpu: 100m`, `memory: 128Mi` |
| **Limits** | Container maximum कितना use कर सकता है (CPU throttle होता है, memory → OOMKilled) | `memory: 256Mi` |
| **millicores (m)** | CPU की unit: `1000m` = 1 vCPU | `250m` = quarter core |
| **QoS class** | Guaranteed / Burstable / BestEffort, यह तय करता है कि पहले किसे evict किया जाएगा | Requests = limits → Guaranteed |
| **Taint** | Node को mark करता है ताकि Pods उससे दूर रहें जब तक वे tolerate न करें | GPU nodes only for GPU jobs |
| **Toleration** | Pod को tainted node पर schedule होने देता है | `tolerations: [{key: gpu}]` |
| **nodeSelector / node affinity** | Pods को सिर्फ़ उन्हीं nodes पर चलाता है जिन पर certain labels हों | `disktype: ssd` |
| **Pod affinity / anti-affinity** | Pods को दूसरे Pods के पास या उनसे दूर place करता है | Spread replicas across AZs |
| **Topology spread constraints** | Pods को zones/nodes में बराबर फैलाता है | `maxSkew: 1` per AZ |
| **PodDisruptionBudget (PDB)** | Voluntary disruptions के दौरान कम से कम कितने Pods up रहने चाहिए | `minAvailable: 2` during node upgrades |
| **PriorityClass / preemption** | Cluster full होने पर important Pods कम priority वाले Pods को evict कर सकते हैं | System-critical workloads |
| **Eviction** | Node के resources खत्म होने पर kubelet Pods को हटा देता है | Memory pressure |
| **Cordon / drain** | Node को unschedulable mark करना / उसके Pods को safely दूसरी जगह move करना | `kubectl drain node-1 --ignore-daemonsets` |

---

## 9. Health, lifecycle और Pod status

| शब्द | इसका मतलब | Example |
| ---- | --------- | ------- |
| **Liveness probe** | "क्या यह ज़िंदा है?" Fail होने पर container restart होता है | `httpGet /healthz` |
| **Readiness probe** | "क्या यह traffic ले सकता है?" Fail होने पर Service endpoints से हटा दिया जाता है | Warming caches |
| **Startup probe** | Slow-starting apps को liveness checks शुरू होने से पहले time देता है | Legacy Java app |
| **restartPolicy** | `Always` (default), `OnFailure`, `Never` | Jobs use `OnFailure` |
| **Pod phases** | `Pending`, `Running`, `Succeeded`, `Failed`, `Unknown` | `kubectl get pods` STATUS |
| **CrashLoopBackOff** | Container बार-बार crash हो रहा है; kubelet हर restart के बीच ज़्यादा देर wait करता है | `kubectl logs --previous` |
| **ImagePullBackOff / ErrImagePull** | Image pull नहीं हो पा रही (गलत name/tag, access नहीं) | Check registry auth |
| **OOMKilled** | Container ने अपनी memory limit cross कर दी और kill हो गया | Raise limit or fix leak |
| **Pending** | Pod अभी तक schedule नहीं हुआ (कोई node fit नहीं, PVC bound नहीं) | `kubectl describe pod` → Events |
| **Rolling update** | Pods को धीरे-धीरे replace करना ताकि app available रहे | `maxSurge: 1`, `maxUnavailable: 0` |
| **Rollback** | पिछले ReplicaSet revision पर वापस जाना | `kubectl rollout undo` |
| **Graceful termination** | SIGTERM → `terminationGracePeriodSeconds` (30s) wait → SIGKILL | Finish in-flight requests |
| **Self-healing** | K8s fail हुए Pods को automatically restart, replace और reschedule करता है | Node dies → Pods move |

---

## 10. Objects और API concepts

| शब्द | इसका मतलब | Example |
| ---- | --------- | ------- |
| **Object / resource** | API में कोई भी persistent entity | Pod, Service, Deployment |
| **Manifest** | YAML/JSON file जो objects को describe करती है | `deployment.yaml` |
| **apiVersion / kind** | API group+version और object का type | `apps/v1`, `Deployment` |
| **metadata** | Name, namespace, labels, annotations | `name: web` |
| **spec** | Desired state जो आप लिखते हैं | `replicas: 3` |
| **status** | Actual state जो Kubernetes report करता है | `readyReplicas: 3` |
| **Desired state** | जो आपने declare किया; controllers reality को उससे match कराते हैं | Declarative model |
| **Declarative vs imperative** | End state describe करो (`apply -f`) बनाम commands दो (`create`, `scale`) | Use declarative + Git |
| **Labels** | Key-value tags जो objects को group और select करने के काम आते हैं | `app: web`, `tier: backend` |
| **Selectors** | Labels पर queries जो objects को आपस में connect करती हैं | Service `selector: {app: web}` |
| **Annotations** | Tools के लिए non-identifying metadata | `alb.ingress.kubernetes.io/scheme` |
| **Owner reference** | Child को उसके parent से link करता है, garbage collection के लिए | Pod → ReplicaSet → Deployment |
| **Finalizer** | Cleanup खत्म होने तक deletion को block करता है | PVC protection |
| **CRD** (CustomResourceDefinition) | API में आपके अपने object types जोड़ता है | `Certificate` from cert-manager |
| **Operator** | Controller + CRDs जो complex software चलाने को automate करते हैं | Prometheus Operator, database operators |
| **Events** | Object के साथ क्या हुआ, उसके short-lived records | `kubectl get events --sort-by=.lastTimestamp` |

---

## 11. Tools और ecosystem

| शब्द | इसका मतलब | Example |
| ---- | --------- | ------- |
| **kubectl** | API server से बात करने का official CLI | `kubectl get pods -o wide` |
| **Minikube / kind / k3d** | Learning और CI के लिए local single- या multi-node clusters | `minikube start` |
| **Helm / chart** | Kubernetes का package manager / templated manifests का एक package | `helm install ingress-nginx …` |
| **Kustomize** | अलग-अलग environments के लिए template-free overlays (kubectl में built-in) | `kubectl apply -k overlays/prod` |
| **GitOps / Argo CD / Flux** | Git source of truth होता है; cluster के अंदर का agent उसे sync करता है | Merge to Git = deploy |
| **eksctl** | EKS clusters बनाने और manage करने का CLI | `eksctl create cluster -f cluster.yaml` |
| **metrics-server** | `kubectl top` और HPA के लिए CPU/memory usage collect करता है | `kubectl top pods` |
| **Prometheus / Grafana** | Metrics collection और dashboards | Alert on high error rate |
| **k9s / Lens** | Clusters के लिए terminal / desktop UIs | Fast troubleshooting |
| **Container registry** | Images को store करती है | Docker Hub, Amazon ECR, GHCR |
| **CNCF** | Cloud Native Computing Foundation, Kubernetes और उसके ecosystem का घर | CKA / CKAD certifications |
