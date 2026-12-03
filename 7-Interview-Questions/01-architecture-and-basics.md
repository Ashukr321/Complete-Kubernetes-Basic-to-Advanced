# Interview Questions: Kubernetes Architecture and Basics

Core questions on why Kubernetes exists, how a cluster is built, and what happens when you run `kubectl apply`.

## Beginner

### Q1. Why do we need Kubernetes? What problems does manual container deployment have?

- Containers crash and nobody restarts them automatically.
- Traffic spikes need more containers; traffic drops waste money. Manual scaling is slow.
- No built-in load balancing or service discovery across many containers and machines.
- Rolling out a new version without downtime, and rolling back, is hard by hand.
- Kubernetes (K8s) automates: self-healing, scaling, load balancing, rollouts/rollbacks, and scheduling over many machines.

### Q2. What is Kubernetes?

- An open-source **container orchestration** platform (originally from Google, now CNCF).
- You declare the **desired state** (e.g. "3 replicas of this image") in YAML; Kubernetes continuously works to make the **actual state** match it.
- It is a platform for running and managing containerized apps across a **cluster** of machines.

### Q3. What is a cluster, a Node, and a Pod?

| Term | Meaning |
| ---- | ------- |
| **Cluster** | Control plane + a set of worker Nodes |
| **Node** | A machine (VM or physical) that runs workloads |
| **Pod** | Smallest deployable unit; one or more containers sharing network and storage |

### Q4. What are the main components of the control plane (master)?

- **kube-apiserver**: front door; all communication goes through it (REST API).
- **etcd**: consistent key-value store holding all cluster state.
- **kube-scheduler**: picks a Node for each unscheduled Pod.
- **kube-controller-manager**: runs controllers (Node, ReplicaSet, Deployment, Endpoints...) that reconcile state.
- **cloud-controller-manager**: talks to the cloud provider (load balancers, volumes, node lifecycle).

### Q5. What runs on every worker Node?

- **kubelet**: agent that makes sure the containers of assigned Pods are running and healthy; reports status to the API server.
- **kube-proxy**: maintains network rules (iptables/IPVS) so Services route traffic to Pods.
- **Container runtime**: runs the containers (containerd or CRI-O) via the CRI interface.

### Q6. What does Kubernetes NOT manage for you?

- It does **not** create the machines, networks, or the cluster infrastructure itself (you or a managed service like EKS/GKE/AKS/kops/Terraform does that).
- It does not build your images, write your app, or provide a CI/CD pipeline.
- Kubernetes only manages the **containers on the Nodes you give it**.

### Q7. What is the difference between Docker and Kubernetes?

- Docker builds and runs containers on **one host**. Kubernetes orchestrates containers across **many hosts**.
- Docker Compose/Swarm give basic multi-container handling; Kubernetes adds self-healing, autoscaling, rollouts, and a rich API.
- They are complementary: you build an image with Docker (or Buildah/Kaniko), Kubernetes runs it.

## Intermediate

### Q8. Is Docker still used as the runtime in Kubernetes? What happened to dockershim?

- **dockershim was removed in Kubernetes 1.24.** The kubelet no longer talks to Docker Engine directly.
- Kubernetes uses any **CRI**-compliant runtime; **containerd** is the default (also CRI-O).
- Images built with Docker are OCI images and **still run fine**; only Docker-as-runtime on the Node is gone.
- Use `crictl` (not `docker ps`) to inspect containers on a Node.

### Q9. What is etcd and why is it critical?

- A distributed, consistent key-value store (Raft consensus) holding **all** cluster data: objects, config, Secrets.
- Only the API server talks to etcd.
- If etcd is lost, the cluster state is lost, so **back it up** (`etcdctl snapshot save`) and run 3 or 5 members for HA.
- Secrets are only base64-encoded by default; enable **encryption at rest**.

### Q10. Explain what happens when you run `kubectl apply -f deploy.yaml`.

1. kubectl reads kubeconfig, authenticates, and sends the request to the **API server**.
2. API server performs authentication, authorization (RBAC), admission control, validation; then stores the object in **etcd**.
3. **Deployment controller** sees the new Deployment and creates a **ReplicaSet**; the ReplicaSet controller creates **Pod** objects (no Node yet).
4. **Scheduler** sees unscheduled Pods, picks a Node (filtering and scoring), and writes `nodeName` via the API server.
5. **kubelet** on that Node sees the Pod assigned to it, asks the runtime (containerd) to pull the image and start containers, sets up networking (CNI) and volumes.
6. kubelet reports Pod status back to the API server.

### Q11. What is the reconciliation (control) loop?

- A controller watches the API server for the **desired state** and compares it to the **current state**.
- If they differ, it acts (create/delete Pods, etc.) until they match, then keeps watching.
- This is why Pods killed by hand get recreated and why Kubernetes is called **declarative** and self-healing.

### Q12. How does the scheduler pick a Node?

- **Filtering**: removes Nodes that cannot run the Pod (not enough CPU/memory requests, taints without toleration, nodeSelector/affinity mismatch, ports, volumes).
- **Scoring**: ranks the remaining Nodes (spread, resource balance, affinity preferences) and picks the best.
- Influence it with `nodeSelector`, affinity/anti-affinity, taints/tolerations, topology spread constraints.

### Q13. What is the role of kubelet? Is it a Pod?

- kubelet watches the API server for Pods assigned to its Node and drives the runtime to match the spec.
- Runs liveness/readiness/startup probes and reports Node and Pod status.
- It runs as a **systemd service on the host**, not as a Pod (with kubeadm it also runs control plane components as **static Pods** from `/etc/kubernetes/manifests`).

### Q14. Kubernetes vs Docker Swarm vs AWS ECS?

| Feature | Kubernetes | Docker Swarm | AWS ECS |
| ------- | ---------- | ------------ | ------- |
| Portability | Any cloud / on-prem | Any | AWS only |
| Complexity | High, very powerful | Low | Low-medium |
| Ecosystem | Huge (Helm, operators, CRDs) | Small | AWS integrated |
| Autoscaling | HPA, VPA, Cluster Autoscaler | Limited | Service autoscaling |
| Config format | YAML manifests | Compose files | Task definitions |

- Choose ECS for simple AWS-only needs, Kubernetes for portability and ecosystem. Swarm is largely legacy.

### Q15. What are the common ways to set up a cluster?

- **Local/learning**: minikube, kind, Docker Desktop, k3s.
- **Self-managed**: kubeadm, kops, kubespray.
- **Managed**: EKS (AWS), GKE (Google), AKS (Azure). The provider runs the control plane; you manage worker Nodes (or use Fargate/Autopilot).

## Advanced / Scenario-based

### Q16. In a managed service like EKS, who manages what?

- Provider: control plane (API server, etcd, scheduler, controller-manager), its HA and upgrades.
- You: worker Nodes (managed node groups or self-managed), networking (VPC CNI), IAM/RBAC, add-ons, workloads, and Node OS/version upgrades.
- You cannot SSH into the control plane or touch etcd directly.

### Q17. What happens if the control plane goes down? Do running apps stop?

- Existing Pods **keep running**; kubelet and the runtime do not need the control plane to keep containers alive.
- You cannot create/update/scale anything, new Pods are not scheduled, failed Pods are not replaced, and Services' endpoints stop updating.
- Hence HA control plane: multiple API servers behind a load balancer and a 3/5-member etcd.

### Q18. A Node goes to `NotReady`. What happens and how do you investigate?

- Node controller marks the Node `NotReady` after a grace period (about 40s) and, after ~5 min via default tolerations, **evicts** Pods; controllers recreate them on other Nodes.
- Investigate:
```bash
kubectl get nodes
kubectl describe node <node>          # Conditions, events, pressure
ssh <node>; systemctl status kubelet; journalctl -u kubelet -n 100
```
- Common causes: kubelet stopped, disk/memory pressure, network partition, CNI failure, runtime down.

### Q19. A Pod stays `Pending`. How do you troubleshoot?

```bash
kubectl describe pod <pod>     # read Events at the bottom
```
- `Insufficient cpu/memory`: Pod requests exceed free capacity; scale Nodes or reduce requests.
- `node(s) had untolerated taint` or nodeSelector/affinity mismatch.
- `unbound PersistentVolumeClaim`: no PV or StorageClass problem.
- No Nodes at all or scheduler not running.

### Q20. How do you upgrade a Kubernetes cluster with minimal downtime?

- Upgrade **one minor version at a time** (e.g. 1.29 to 1.30); control plane first, then Nodes (version skew policy).
- For each Node: `kubectl cordon`, `kubectl drain --ignore-daemonsets --delete-emptydir-data`, upgrade kubelet/runtime, `kubectl uncordon`.
- Use **PodDisruptionBudgets** and multiple replicas so drains do not take apps down.
- Back up etcd first. In managed services, use rolling node-group upgrades or blue/green node groups.
