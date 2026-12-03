# Interview Questions: Pods, Deployments and Services

Yeh questions workloads chalane ke baare mein hain: Pods, ReplicaSets, Deployments, Services, probes, resources, aur common failures ko debug karna.

## Beginner

### Q1. Pod kya hai? Containers ko directly kyun nahi chalate?

- Kubernetes ki sabse chhoti deployable unit: ek ya zyada containers jo **same network namespace (ek IP)** aur volumes share karte hain.
- Pod ke containers `localhost` par baat karte hain aur hamesha same Node par schedule hote hain.
- Pods **ephemeral** hote hain: mar jaye to naya Pod naye IP ke saath aata hai, isliye bare Pods kam hi banate hain.
- Multi-container patterns: sidecar, init container, adapter, ambassador.

### Q2. ReplicaSet kya hai? Deployment se kya alag hai?

- **ReplicaSet** fixed number ke identical Pods chalaye rakhta hai (self-healing, scaling).
- **Deployment** ReplicaSets ko manage karta hai aur **rolling updates, rollback aur revision history** add karta hai.
- Practice mein Deployment banate hain; Deployment hi ReplicaSets banata aur own karta hai.

### Q3. Deployment kya hai? Ek minimal example dikhao.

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
- `selector.matchLabels` aur `template.metadata.labels` match hone chahiye.

### Q4. Labels aur selectors kya hain?

- **Labels** objects par lage key/value pairs hain (`app=web`, `env=prod`).
- **Selectors** labels ke through objects choose karte hain; Deployments, ReplicaSets aur Services sab apne Pods dhundhne ke liye inhe use karte hain.
- Example: `kubectl get pods -l app=web,env=prod`.
- Annotations similar hain lekin non-identifying metadata ke liye, aur unpar select nahi kar sakte.

### Q5. Service kya hai aur kyun chahiye?

- Pod IPs badalte rehte hain, isliye **Service** ek **stable virtual IP aur DNS name** deti hai aur matching Pods (label selector se) mein load-balance karti hai.
- DNS: `<service>.<namespace>.svc.cluster.local`.
- kube-proxy rules program karta hai; sirf **Ready** Pods ko traffic milta hai.

### Q6. Service ke types batao.

| Type | Purpose |
| ---- | ------- |
| **ClusterIP** (default) | Sirf internal virtual IP |
| **NodePort** | Har Node par ek port (30000-32767) kholta hai |
| **LoadBalancer** | Cloud load balancer (ELB/NLB) provision karta hai |
| **ExternalName** | External name ka DNS CNAME |
| **Headless** (`clusterIP: None`) | VIP nahi; DNS Pod IPs return karta hai (StatefulSets ke saath use hota hai) |

### Q7. Imperative vs declarative approach?

- **Imperative**: Kubernetes ko step by step batate ho kya karna hai: `kubectl create deployment web --image=nginx`, `kubectl scale`, `kubectl edit`.
- **Declarative**: YAML mein desired state likhte ho aur `kubectl apply -f` karte ho; changes Kubernetes khud figure out karta hai.
- Production ke liye declarative better hai: reviewable, version-controlled (Git), repeatable, GitOps friendly.

## Intermediate

### Q8. Rolling update kaise kaam karta hai? Rollback kaise karte hain?

- Deployment ek **naya ReplicaSet** banata hai aur dheere-dheere usse scale up karta hai jabki purane ko scale down karta hai.
- `strategy.rollingUpdate.maxSurge` (extra Pods allowed) aur `maxUnavailable` (kitne Pods down ho sakte hain) se control hota hai.
```bash
kubectl set image deployment/web web=nginx:1.28
kubectl rollout status deployment/web
kubectl rollout history deployment/web
kubectl rollout undo deployment/web            # or --to-revision=2
```
- Doosri strategy: `Recreate` (sab kill karo, phir naye start karo, downtime hota hai).

### Q9. Application ko scale kaise karte hain?

- Manual: `kubectl scale deployment web --replicas=5`, ya YAML mein `replicas` edit karo.
- Automatic: **HPA** (Horizontal Pod Autoscaler) CPU/memory/custom metrics par: `kubectl autoscale deployment web --min=2 --max=10 --cpu-percent=70`.
- HPA ko metrics-server aur Pod **resource requests** set hone chahiye. Nodes Cluster Autoscaler/Karpenter se scale hote hain.

### Q10. Liveness, readiness aur startup probes samjhao.

| Probe | Kaunsa sawaal | Fail hone par |
| ----- | ------------------- | ---------- |
| **liveness** | Container zinda hai? | Container **restart** hota hai |
| **readiness** | Traffic serve kar sakta hai? | Pod Service endpoints se hat jata hai (restart **nahi**) |
| **startup** | Slow app start ho gaya? | Pass hone tak baaki probes disable; fail = restart |

```yaml
readinessProbe:
  httpGet: { path: /healthz, port: 80 }
  initialDelaySeconds: 5
  periodSeconds: 10
```
- Types: `httpGet`, `tcpSocket`, `exec`, `grpc`.

### Q11. `imagePullPolicy` kya hai?

- `IfNotPresent`: sirf tab pull karo jab image Node par na ho (tagged images ka default).
- `Always`: hamesha registry check karo (`:latest` ya bina tag ka default).
- `Never`: kabhi pull nahi, sirf local image.
- Best practice: specific immutable tags (ya digests) use karo, `:latest` avoid karo.

### Q12. Resource requests vs limits?

- **requests**: guaranteed amount; **scheduler** isi se Pod place karta hai.
- **limits**: maximum allowed. CPU limit se zyada hone par **throttle** hota hai; memory limit se zyada hone par container **OOMKilled** ho jata hai.
- QoS classes: **Guaranteed** (requests = limits), **Burstable**, **BestEffort** (kuch set nahi; sabse pehle evict).
```yaml
resources:
  requests: { cpu: 100m, memory: 128Mi }
  limits:   { cpu: 500m, memory: 256Mi }
```

### Q13. Service Pods ko kaise dhundhti hai aur Endpoints kya hain?

- Service ka `selector` Pod labels se match karta hai; control plane **EndpointSlices** maintain karta hai jisme **Ready** matching Pods ke IPs hote hain.
- Agar Service par traffic nahi aa raha to check karo: `kubectl get endpoints <svc>` (khaali = selector mismatch ya Pods Ready nahi) aur `targetPort` container port ke barabar hai.

### Q14. Har DevOps engineer ko kaun se kubectl commands aane chahiye?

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

### Q15. Pod `CrashLoopBackOff` mein hai. Kaise debug karoge?

- Matlab container start hota hai, exit ho jata hai, aur kubelet exponential back-off (max 5 min) ke saath restart karta hai.
```bash
kubectl describe pod <pod>             # exit code, reason, last state, events
kubectl logs <pod> --previous          # logs of the crashed container
```
- Exit code 1 = app error; 137 = SIGKILL/**OOMKilled** (memory limit badhao); 139 = segfault; restartPolicy Always ke saath 0 = main process turant exit ho gaya.
- Doosre causes: galat command/args, missing ConfigMap/Secret/env var, failing liveness probe (bahut aggressive), DB tak pahunch nahi.
- `kubectl run debug --image=busybox -it --rm -- sh` try karo ya command ko `sleep` se override karke exec karo.

### Q16. Pod `ImagePullBackOff` / `ErrImagePull` mein hai. Kya check karoge?

```bash
kubectl describe pod <pod>    # Events show the exact pull error
```
- Image name ya tag mein typo; tag exist nahi karta.
- Private registry bina `imagePullSecrets` ke (`kubectl create secret docker-registry` se banao).
- EKS/ECR par: Node IAM role ke paas ECR permissions nahi ya token expire ho gaya.
- Registry unreachable (network/NAT/DNS) ya Docker Hub rate limits.

### Q17. Service ban gayi hai lekin app tak pahunch nahi pa rahe. Checks step by step batao.

1. `kubectl get pods -l app=web`: Pods Running **aur Ready** hain?
2. `kubectl get endpoints web`: khaali hai to label selector mismatch ya Pods Ready nahi.
3. `port`/`targetPort` ko container ke asli listening port se check karo.
4. Andar se test karo: `kubectl exec -it <pod> -- curl web:80`; DNS check karo (`nslookup web`).
5. `kubectl port-forward pod/<pod> 8080:80` se Pod ko directly test karo taaki app vs Service alag ho jaye.
6. NodePort/LoadBalancer ke liye: security groups, NetworkPolicies, Ingress rules.

### Q18. Rolling update atak gaya / naye Pods Ready nahi ho rahe. Kya hota hai aur kya karoge?

- Deployment purane Pods chalaye rakhta hai (`maxUnavailable` ki wajah se), isliye traffic lost nahi hota, lekin rollout complete nahi hota (`progressDeadlineSeconds` default 600s ke baad failed mark hota hai).
```bash
kubectl rollout status deployment/web
kubectl describe pod <new-pod> ; kubectl logs <new-pod>
kubectl rollout undo deployment/web
```
- Usual causes: bad image, failing readiness probe, insufficient resources, missing config.

### Q19. Zero-downtime deployments kaise achieve karte hain?

- Multiple replicas ke saath `maxUnavailable: 0` aur `maxSurge: 1`.
- Sahi **readiness probe** taaki traffic sirf ready Pods ko jaye.
- `preStop` hook / `terminationGracePeriodSeconds` taaki in-flight requests complete hon aur app SIGTERM handle kare.
- Voluntary disruptions (drains, upgrades) ke liye **PodDisruptionBudget**.

### Q20. Pod baar-baar `OOMKilled` ho raha hai ya CPU low hone par bhi app slow hai. Tune kaise karoge?

- `kubectl describe pod` mein `Reason: OOMKilled`, exit code 137 dikhta hai. `kubectl top pod` ya Prometheus se actual usage dekho, phir memory **limit** badhao aur request ko typical usage ke paas rakho.
- Low CPU dikhane par bhi slow app mein bahut kam CPU limit se **CPU throttling** ho sakti hai (`container_cpu_cfs_throttled_*` metrics dekho); CPU limit badhao ya hata do, sensible request rakho.
- Namespace-level guardrails ke liye HPA/VPA aur `LimitRange`/`ResourceQuota` use karo.
