# Interview Questions: Pods, Deployments and Services

Questions on running workloads: Pods, ReplicaSets, Deployments, Services, probes, resources, and debugging common failures.

## Beginner

### Q1. What is a Pod? Why not run containers directly?

- The smallest deployable unit in Kubernetes: one or more containers sharing the **same network namespace (one IP)** and volumes.
- Containers in a Pod talk over `localhost` and are always scheduled on the same Node.
- Pods are **ephemeral**: when they die they are replaced by new ones with a new IP, so you rarely create bare Pods.
- Multi-container patterns: sidecar, init container, adapter, ambassador.

### Q2. What is a ReplicaSet? How is it different from a Deployment?

- A **ReplicaSet** keeps a fixed number of identical Pods running (self-healing, scaling).
- A **Deployment** manages ReplicaSets and adds **rolling updates, rollback and revision history**.
- In practice you create Deployments; the Deployment creates and owns the ReplicaSets.

### Q3. What is a Deployment? Show a minimal example.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 3
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: web
          image: nginx:1.27
          ports:
            - containerPort: 80
```
- `selector.matchLabels` must match `template.metadata.labels`.

### Q4. What are labels and selectors?

- **Labels** are key/value pairs attached to objects (`app=web`, `env=prod`).
- **Selectors** pick objects by labels; Deployments, ReplicaSets, and Services all use them to find their Pods.
- Example: `kubectl get pods -l app=web,env=prod`.
- Annotations are similar but for non-identifying metadata and cannot be selected on.

### Q5. What is a Service and why do we need it?

- Pod IPs change, so a **Service** gives a **stable virtual IP and DNS name** and load-balances across the matching Pods (via label selector).
- DNS: `<service>.<namespace>.svc.cluster.local`.
- kube-proxy programs the rules; only **Ready** Pods receive traffic.

### Q6. Name the Service types.

| Type | Purpose |
| ---- | ------- |
| **ClusterIP** (default) | Internal-only virtual IP |
| **NodePort** | Opens a port (30000-32767) on every Node |
| **LoadBalancer** | Provisions a cloud load balancer (ELB/NLB) |
| **ExternalName** | DNS CNAME to an external name |
| **Headless** (`clusterIP: None`) | No VIP; DNS returns Pod IPs (used with StatefulSets) |

### Q7. Imperative vs declarative approach?

- **Imperative**: tell Kubernetes what to do step by step: `kubectl create deployment web --image=nginx`, `kubectl scale`, `kubectl edit`.
- **Declarative**: describe the desired state in YAML and `kubectl apply -f`; Kubernetes figures out the changes.
- Declarative is preferred for production: reviewable, version-controlled (Git), repeatable, GitOps friendly.

## Intermediate

### Q8. How does a rolling update work? How do you roll back?

- Deployment creates a **new ReplicaSet** and gradually scales it up while scaling the old one down.
- Controlled by `strategy.rollingUpdate.maxSurge` (extra Pods allowed) and `maxUnavailable` (Pods that may be down).
```bash
kubectl set image deployment/web web=nginx:1.28
kubectl rollout status deployment/web
kubectl rollout history deployment/web
kubectl rollout undo deployment/web            # or --to-revision=2
```
- Other strategy: `Recreate` (kill all, then start new, causes downtime).

### Q9. How do you scale an application?

- Manual: `kubectl scale deployment web --replicas=5`, or edit `replicas` in YAML.
- Automatic: **HPA** (Horizontal Pod Autoscaler) based on CPU/memory/custom metrics: `kubectl autoscale deployment web --min=2 --max=10 --cpu-percent=70`.
- HPA needs metrics-server and Pod **resource requests** set. Nodes scale via Cluster Autoscaler/Karpenter.

### Q10. Explain liveness, readiness and startup probes.

| Probe | Question it answers | On failure |
| ----- | ------------------- | ---------- |
| **liveness** | Is the container alive? | Container is **restarted** |
| **readiness** | Can it serve traffic? | Pod removed from Service endpoints (**not** restarted) |
| **startup** | Has the slow app finished starting? | Disables other probes until it passes; fail = restart |

```yaml
readinessProbe:
  httpGet: { path: /healthz, port: 80 }
  initialDelaySeconds: 5
  periodSeconds: 10
```
- Types: `httpGet`, `tcpSocket`, `exec`, `grpc`.

### Q11. What is `imagePullPolicy`?

- `IfNotPresent`: pull only if image is not on the Node (default for tagged images).
- `Always`: always check the registry (default for `:latest` or no tag).
- `Never`: never pull, use local image only.
- Best practice: use specific immutable tags (or digests), avoid `:latest`.

### Q12. Resource requests vs limits?

- **requests**: guaranteed amount; the **scheduler** uses it to place the Pod.
- **limits**: maximum allowed. CPU over the limit is **throttled**; memory over the limit gets the container **OOMKilled**.
- QoS classes: **Guaranteed** (requests = limits), **Burstable**, **BestEffort** (none set; evicted first).
```yaml
resources:
  requests: { cpu: 100m, memory: 128Mi }
  limits:   { cpu: 500m, memory: 256Mi }
```

### Q13. How does a Service find Pods and what are Endpoints?

- The Service's `selector` matches Pod labels; the control plane maintains **EndpointSlices** listing IPs of **Ready** matching Pods.
- If a Service has no traffic, check: `kubectl get endpoints <svc>` (empty = selector mismatch or Pods not Ready) and that `targetPort` equals the container port.

### Q14. Useful kubectl commands every DevOps engineer should know?

```bash
kubectl get pods -o wide -n <ns>            # list with Node and IP
kubectl describe pod <pod>                  # events, state
kubectl logs <pod> [-c container] [--previous] [-f]
kubectl exec -it <pod> -- sh
kubectl apply -f x.yaml ; kubectl delete -f x.yaml
kubectl get all ; kubectl get events --sort-by=.lastTimestamp
kubectl port-forward svc/web 8080:80
kubectl top pods ; kubectl config use-context <ctx>
kubectl explain deployment.spec.strategy
kubectl get deploy web -o yaml ; kubectl diff -f x.yaml
```

## Advanced / Scenario-based

### Q15. A Pod is in `CrashLoopBackOff`. How do you debug?

- It means the container starts, exits, and kubelet restarts it with exponential back-off (up to 5 min).
```bash
kubectl describe pod <pod>             # exit code, reason, last state, events
kubectl logs <pod> --previous          # logs of the crashed container
```
- Exit code 1 = app error; 137 = SIGKILL/**OOMKilled** (raise memory limit); 139 = segfault; 0 with restartPolicy Always = main process exits immediately.
- Other causes: wrong command/args, missing ConfigMap/Secret/env var, failing liveness probe (too aggressive), cannot reach DB.
- Try `kubectl run debug --image=busybox -it --rm -- sh` or override the command to `sleep` and exec in.

### Q16. A Pod is in `ImagePullBackOff` / `ErrImagePull`. What do you check?

```bash
kubectl describe pod <pod>    # Events show the exact pull error
```
- Typo in image name or tag; tag does not exist.
- Private registry without `imagePullSecrets` (create with `kubectl create secret docker-registry`).
- On EKS/ECR: Node IAM role lacks ECR permissions or token expired.
- Registry unreachable (network/NAT/DNS) or Docker Hub rate limits.

### Q17. Your Service is created but you cannot reach the app. Walk through the checks.

1. `kubectl get pods -l app=web`: are Pods Running **and Ready**?
2. `kubectl get endpoints web`: empty means label selector mismatch or Pods not Ready.
3. Check `port`/`targetPort` vs the container's real listening port.
4. Test from inside: `kubectl exec -it <pod> -- curl web:80`; check DNS (`nslookup web`).
5. Test the Pod directly via `kubectl port-forward pod/<pod> 8080:80` to isolate app vs Service.
6. For NodePort/LoadBalancer: security groups, NetworkPolicies, Ingress rules.

### Q18. A rolling update is stuck / new Pods never become Ready. What happens and what do you do?

- The Deployment keeps old Pods running (because of `maxUnavailable`), so traffic is not lost, but rollout does not complete (`progressDeadlineSeconds` default 600s marks it failed).
```bash
kubectl rollout status deployment/web
kubectl describe pod <new-pod> ; kubectl logs <new-pod>
kubectl rollout undo deployment/web
```
- Usual causes: bad image, failing readiness probe, insufficient resources, missing config.

### Q19. How do you achieve zero-downtime deployments?

- Multiple replicas with `maxUnavailable: 0` and `maxSurge: 1`.
- A correct **readiness probe** so traffic goes only to ready Pods.
- `preStop` hook / `terminationGracePeriodSeconds` so in-flight requests finish and the app handles SIGTERM.
- **PodDisruptionBudget** for voluntary disruptions (drains, upgrades).

### Q20. Pod keeps getting `OOMKilled` or the app is slow though CPU is low. How do you tune?

- `kubectl describe pod` shows `Reason: OOMKilled`, exit code 137. Check actual usage with `kubectl top pod` or Prometheus, then raise the memory **limit** and set the request near typical usage.
- Slow app with low reported CPU may be **CPU throttling** from a too-low CPU limit (check `container_cpu_cfs_throttled_*` metrics); raise or remove the CPU limit, keep a sensible request.
- Use HPA/VPA and `LimitRange`/`ResourceQuota` for namespace-level guardrails.
