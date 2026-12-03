# Key Kubernetes Terminology

Every term you will meet in docs, YAML files, `kubectl` output and interviews, grouped by topic. Each one has a one-line meaning and an example.

**Contents**

1. [Cluster and infrastructure](#1-cluster-and-infrastructure)
2. [Control plane components](#2-control-plane-components)
3. [Node components and plugins](#3-node-components-and-plugins)
4. [Workloads](#4-workloads)
5. [Networking](#5-networking)
6. [Storage](#6-storage)
7. [Configuration and security](#7-configuration-and-security)
8. [Scheduling and resources](#8-scheduling-and-resources)
9. [Health, lifecycle and Pod status](#9-health-lifecycle-and-pod-status)
10. [Objects and API concepts](#10-objects-and-api-concepts)
11. [Tools and ecosystem](#11-tools-and-ecosystem)

---

## 1. Cluster and infrastructure

| Term | What it means | Example |
| ---- | ------------- | ------- |
| **Cluster** | A set of machines (nodes) managed by Kubernetes as one system | One EKS cluster for production |
| **Node** | One machine (VM or physical server) in the cluster | An EC2 instance |
| **Control plane** | The "brain": components that store state and make decisions (formerly "master node") | Managed by AWS in EKS |
| **Worker node** | A node that runs your application Pods | `kubectl get nodes` |
| **Node group / node pool** | A group of identical worker nodes, scaled together | EKS managed node group of `t3.medium` |
| **Namespace** | A virtual cluster inside a cluster, to separate teams, apps or environments | `kubectl get pods -n dev` |
| **kubeconfig** | File (`~/.kube/config`) with clusters, users and credentials for `kubectl` | `aws eks update-kubeconfig …` writes it |
| **Context** | A named cluster + user + namespace combination in kubeconfig | `kubectl config use-context prod` |
| **Managed Kubernetes** | Cloud provider runs the control plane for you | EKS, AKS, GKE |
| **High availability (HA)** | Control plane and apps spread over several nodes/AZs so one failure doesn't cause an outage | 3 control-plane nodes across 3 AZs |

---

## 2. Control plane components

| Term | What it means | Example |
| ---- | ------------- | ------- |
| **kube-apiserver** | Front door of the cluster. Every request (kubectl, kubelets, controllers) goes through it | `kubectl apply` sends HTTPS calls to it |
| **etcd** | Consistent key-value database holding the whole cluster state | Back it up: losing etcd means losing the cluster config |
| **kube-scheduler** | Picks which node each new Pod runs on, based on resources and rules | Pod `Pending` until scheduled |
| **kube-controller-manager** | Runs control loops that move actual state toward desired state | ReplicaSet controller recreates deleted Pods |
| **cloud-controller-manager** | Talks to the cloud API: load balancers, volumes, node info | Creates an AWS ELB for a `LoadBalancer` Service |
| **Controller** | A loop that watches objects and acts to fix differences | Deployment, Node, Job controllers |
| **Reconciliation loop** | Observe → compare with desired state → act → repeat | Why K8s "self-heals" |

---

## 3. Node components and plugins

| Term | What it means | Example |
| ---- | ------------- | ------- |
| **kubelet** | Agent on every node: starts the Pods assigned to it and reports their health | Restarts a crashed container |
| **kube-proxy** | Programs network rules (iptables/IPVS) so Service IPs reach Pods | Runs as a DaemonSet |
| **Container runtime** | Software that actually pulls images and runs containers | containerd, CRI-O |
| **CRI** (Container Runtime Interface) | Standard API between kubelet and the runtime | Why Docker Engine was dropped (dockershim removed in 1.24) |
| **CNI** (Container Network Interface) | Plugin standard that gives Pods IPs and connects them | AWS VPC CNI, Calico, Cilium |
| **CSI** (Container Storage Interface) | Plugin standard for storage drivers | EBS CSI driver, EFS CSI driver |
| **Add-on** | Extra cluster component installed on top | CoreDNS, metrics-server, VPC CNI |

---

## 4. Workloads

| Term | What it means | Example |
| ---- | ------------- | ------- |
| **Pod** | Smallest deployable unit: one or more containers sharing network (localhost) and volumes | One Pod = one app instance |
| **Container** | A running instance of an image inside a Pod | `nginx:1.27` |
| **Image** | Packaged app + dependencies, pulled from a registry | `123.dkr.ecr…/task-api:3f9c2ab` |
| **Init container** | Runs to completion before the app containers start | Wait for DB, run migrations |
| **Sidecar container** | Helper container next to the app in the same Pod | Log shipper, service-mesh proxy |
| **ReplicaSet** | Keeps N identical Pods running | Created by a Deployment |
| **Deployment** | Manages ReplicaSets: rolling updates, rollbacks, scaling, for stateless apps | `kubectl rollout undo deployment/web` |
| **StatefulSet** | Pods with stable names (`db-0`, `db-1`) and their own persistent volume each | Databases, Kafka |
| **DaemonSet** | One Pod on every (or selected) node | Log agent, monitoring agent, kube-proxy |
| **Job** | Runs Pods until a task completes successfully | DB migration, batch report |
| **CronJob** | Creates Jobs on a schedule | `schedule: "0 2 * * *"` nightly backup |
| **Replicas** | Number of identical Pod copies wanted | `replicas: 3` |
| **HPA** (HorizontalPodAutoscaler) | Adds/removes Pods based on CPU, memory or custom metrics | 3 → 10 Pods at 70% CPU |
| **VPA** (VerticalPodAutoscaler) | Adjusts a Pod's CPU/memory requests | Right-sizing |
| **Cluster Autoscaler / Karpenter** | Adds or removes nodes when Pods don't fit | New EC2 node for `Pending` Pods |

---

## 5. Networking

| Term | What it means | Example |
| ---- | ------------- | ------- |
| **Service** | Stable virtual IP + DNS name in front of a set of Pods, with load balancing | `backend.default.svc.cluster.local` |
| **ClusterIP** | Default Service type, reachable only inside the cluster | Internal API, database |
| **NodePort** | Exposes a Service on a port (30000–32767) of every node | `<node-ip>:30080` |
| **LoadBalancer** | Service type that creates a cloud load balancer | AWS ELB with a public DNS name |
| **ExternalName** | Service that is a DNS alias to an outside name | `db.example.com` |
| **Headless Service** | `clusterIP: None`: DNS returns Pod IPs directly | Used with StatefulSets |
| **Endpoints / EndpointSlice** | The list of ready Pod IPs behind a Service | `kubectl get endpointslices` |
| **Ingress** | HTTP(S) routing rules (host/path) to Services | `api.example.com/users` → users-service |
| **Ingress controller** | The component that implements Ingress rules | NGINX Ingress, AWS Load Balancer Controller |
| **Gateway API** | Newer, more expressive successor to Ingress | `Gateway` + `HTTPRoute` |
| **CoreDNS** | Cluster DNS server that resolves Service names | `auth-service` → ClusterIP |
| **NetworkPolicy** | Firewall rules between Pods (needs a CNI that enforces it) | Only backend may reach the DB |
| **Port / targetPort / nodePort** | Service port / container port / port on each node | `port: 80`, `targetPort: 3000` |
| **Service mesh** | Sidecar or node proxies adding mTLS, retries, traffic splitting | Istio, Linkerd |

---

## 6. Storage

| Term | What it means | Example |
| ---- | ------------- | ------- |
| **Volume** | Storage mounted into a Pod's containers; lives as long as the Pod (by type) | `volumes:` + `volumeMounts:` |
| **emptyDir** | Empty folder created with the Pod, deleted with the Pod | Scratch space, cache |
| **hostPath** | Mounts a folder from the node | Single-node dev only |
| **PersistentVolume (PV)** | A piece of storage in the cluster, independent of Pods | An EBS volume |
| **PersistentVolumeClaim (PVC)** | A Pod's request for storage ("give me 10Gi RWO") | `claimName: data-pvc` |
| **StorageClass** | Describes a type of storage and how to create it on demand | `gp3` EBS class |
| **Dynamic provisioning** | PV created automatically when a PVC asks for it | PVC → new EBS volume |
| **Access modes** | RWO (one node), ROX (many read-only), RWX (many read-write), RWOP (one Pod) | EFS supports RWX |
| **Reclaim policy** | What happens to the PV after the PVC is deleted: `Retain` or `Delete` | Keep prod data with `Retain` |
| **ConfigMap / Secret volume** | Mounts config or secrets as files | `/etc/config/app.yaml` |

---

## 7. Configuration and security

| Term | What it means | Example |
| ---- | ------------- | ------- |
| **ConfigMap** | Non-secret configuration as key-value pairs | `LOG_LEVEL: info` |
| **Secret** | Sensitive data (base64-encoded, not encrypted by default) | DB password, API key |
| **Environment variables** | Config passed into containers | `env:` / `envFrom:` |
| **ServiceAccount** | Identity for processes running in a Pod | Mapped to an IAM role with IRSA/Pod Identity |
| **RBAC** | Role-Based Access Control: who can do what | Devs can only `get pods` in `dev` |
| **Role / ClusterRole** | Set of permissions in one namespace / cluster-wide | `pod-reader` |
| **RoleBinding / ClusterRoleBinding** | Gives a Role to a user, group or ServiceAccount | Bind `pod-reader` to `ci-bot` |
| **SecurityContext** | Pod/container security settings | `runAsNonRoot: true` |
| **Pod Security Standards** | Built-in policy levels: privileged, baseline, restricted | Namespace label `enforce: restricted` |
| **ResourceQuota** | Caps total CPU/memory/objects per namespace | Team `dev` max 20 CPUs |
| **LimitRange** | Default and max requests/limits per container in a namespace | Default `256Mi` memory |
| **Admission controller** | Plugin that validates or changes requests before they are stored | Pod Security Admission, OPA Gatekeeper, Kyverno |

---

## 8. Scheduling and resources

| Term | What it means | Example |
| ---- | ------------- | ------- |
| **Requests** | Guaranteed CPU/memory; the scheduler uses it to place Pods | `cpu: 100m`, `memory: 128Mi` |
| **Limits** | Maximum a container may use (CPU throttled, memory → OOMKilled) | `memory: 256Mi` |
| **millicores (m)** | CPU unit: `1000m` = 1 vCPU | `250m` = quarter core |
| **QoS class** | Guaranteed / Burstable / BestEffort, decides who is evicted first | Requests = limits → Guaranteed |
| **Taint** | Marks a node so Pods stay away unless they tolerate it | GPU nodes only for GPU jobs |
| **Toleration** | Lets a Pod be scheduled on a tainted node | `tolerations: [{key: gpu}]` |
| **nodeSelector / node affinity** | Run Pods only on nodes with certain labels | `disktype: ssd` |
| **Pod affinity / anti-affinity** | Place Pods near or away from other Pods | Spread replicas across AZs |
| **Topology spread constraints** | Evenly spread Pods across zones/nodes | `maxSkew: 1` per AZ |
| **PodDisruptionBudget (PDB)** | Minimum Pods that must stay up during voluntary disruptions | `minAvailable: 2` during node upgrades |
| **PriorityClass / preemption** | Important Pods can evict lower-priority ones when the cluster is full | System-critical workloads |
| **Eviction** | Kubelet removes Pods when a node runs out of resources | Memory pressure |
| **Cordon / drain** | Mark a node unschedulable / move its Pods away safely | `kubectl drain node-1 --ignore-daemonsets` |

---

## 9. Health, lifecycle and Pod status

| Term | What it means | Example |
| ---- | ------------- | ------- |
| **Liveness probe** | "Is it alive?" Failing → container restarted | `httpGet /healthz` |
| **Readiness probe** | "Can it take traffic?" Failing → removed from Service endpoints | Warming caches |
| **Startup probe** | Gives slow-starting apps time before liveness checks begin | Legacy Java app |
| **restartPolicy** | `Always` (default), `OnFailure`, `Never` | Jobs use `OnFailure` |
| **Pod phases** | `Pending`, `Running`, `Succeeded`, `Failed`, `Unknown` | `kubectl get pods` STATUS |
| **CrashLoopBackOff** | Container keeps crashing; kubelet waits longer between restarts | `kubectl logs --previous` |
| **ImagePullBackOff / ErrImagePull** | Image can't be pulled (wrong name/tag, no access) | Check registry auth |
| **OOMKilled** | Container exceeded its memory limit and was killed | Raise limit or fix leak |
| **Pending** | Pod not scheduled yet (no node fits, PVC not bound) | `kubectl describe pod` → Events |
| **Rolling update** | Replace Pods gradually so the app stays available | `maxSurge: 1`, `maxUnavailable: 0` |
| **Rollback** | Go back to a previous ReplicaSet revision | `kubectl rollout undo` |
| **Graceful termination** | SIGTERM → wait `terminationGracePeriodSeconds` (30s) → SIGKILL | Finish in-flight requests |
| **Self-healing** | K8s restarts, replaces and reschedules failed Pods automatically | Node dies → Pods move |

---

## 10. Objects and API concepts

| Term | What it means | Example |
| ---- | ------------- | ------- |
| **Object / resource** | Any persistent entity in the API | Pod, Service, Deployment |
| **Manifest** | YAML/JSON file describing objects | `deployment.yaml` |
| **apiVersion / kind** | API group+version and object type | `apps/v1`, `Deployment` |
| **metadata** | Name, namespace, labels, annotations | `name: web` |
| **spec** | Desired state you write | `replicas: 3` |
| **status** | Actual state Kubernetes reports | `readyReplicas: 3` |
| **Desired state** | What you declared; controllers make reality match it | Declarative model |
| **Declarative vs imperative** | Describe the end state (`apply -f`) vs give commands (`create`, `scale`) | Use declarative + Git |
| **Labels** | Key-value tags used to group and select objects | `app: web`, `tier: backend` |
| **Selectors** | Queries on labels that connect objects | Service `selector: {app: web}` |
| **Annotations** | Non-identifying metadata for tools | `alb.ingress.kubernetes.io/scheme` |
| **Owner reference** | Links a child to its parent for garbage collection | Pod → ReplicaSet → Deployment |
| **Finalizer** | Blocks deletion until cleanup finishes | PVC protection |
| **CRD** (CustomResourceDefinition) | Adds your own object types to the API | `Certificate` from cert-manager |
| **Operator** | Controller + CRDs that automate running complex software | Prometheus Operator, database operators |
| **Events** | Short-lived records of what happened to an object | `kubectl get events --sort-by=.lastTimestamp` |

---

## 11. Tools and ecosystem

| Term | What it means | Example |
| ---- | ------------- | ------- |
| **kubectl** | Official CLI to talk to the API server | `kubectl get pods -o wide` |
| **Minikube / kind / k3d** | Local single- or multi-node clusters for learning and CI | `minikube start` |
| **Helm / chart** | Package manager for Kubernetes / a package of templated manifests | `helm install ingress-nginx …` |
| **Kustomize** | Template-free overlays for different environments (built into kubectl) | `kubectl apply -k overlays/prod` |
| **GitOps / Argo CD / Flux** | Git is the source of truth; an in-cluster agent syncs it | Merge to Git = deploy |
| **eksctl** | CLI to create and manage EKS clusters | `eksctl create cluster -f cluster.yaml` |
| **metrics-server** | Collects CPU/memory usage for `kubectl top` and the HPA | `kubectl top pods` |
| **Prometheus / Grafana** | Metrics collection and dashboards | Alert on high error rate |
| **k9s / Lens** | Terminal / desktop UIs for clusters | Fast troubleshooting |
| **Container registry** | Stores images | Docker Hub, Amazon ECR, GHCR |
| **CNCF** | Cloud Native Computing Foundation, home of Kubernetes and its ecosystem | CKA / CKAD certifications |
