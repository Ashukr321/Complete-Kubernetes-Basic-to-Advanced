# Interview Questions: Pods, Deployments and Services

ये प्रश्न workloads चलाने के बारे में हैं: Pods, ReplicaSets, Deployments, Services, probes, resources, और आम failures को debug करना।

## Beginner

### Q1. Pod क्या है? Containers को सीधे क्यों नहीं चलाते?

- Kubernetes की सबसे छोटी deployable unit: एक या ज़्यादा containers जो **same network namespace (एक IP)** और volumes share करते हैं।
- Pod के containers `localhost` पर बात करते हैं और हमेशा same Node पर schedule होते हैं।
- Pods **ephemeral** होते हैं: मर जाएँ तो नया Pod नए IP के साथ आता है, इसलिए bare Pods कम ही बनाते हैं।
- Multi-container patterns: sidecar, init container, adapter, ambassador।

### Q2. ReplicaSet क्या है? Deployment से कैसे अलग है?

- **ReplicaSet** fixed संख्या के identical Pods चलाए रखता है (self-healing, scaling)।
- **Deployment** ReplicaSets को manage करता है और **rolling updates, rollback और revision history** जोड़ता है।
- Practice में Deployment बनाते हैं; Deployment ही ReplicaSets बनाता और own करता है।

### Q3. Deployment क्या है? एक minimal example दिखाइए।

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
- `selector.matchLabels` और `template.metadata.labels` match होने चाहिए।

### Q4. Labels और selectors क्या हैं?

- **Labels** objects पर लगे key/value pairs हैं (`app=web`, `env=prod`)।
- **Selectors** labels के ज़रिए objects चुनते हैं; Deployments, ReplicaSets और Services सब अपने Pods ढूँढने के लिए इन्हें इस्तेमाल करते हैं।
- Example: `kubectl get pods -l app=web,env=prod`।
- Annotations similar हैं लेकिन non-identifying metadata के लिए, और उन पर select नहीं कर सकते।

### Q5. Service क्या है और क्यों चाहिए?

- Pod IPs बदलते रहते हैं, इसलिए **Service** एक **stable virtual IP और DNS name** देती है और matching Pods (label selector से) में load-balance करती है।
- DNS: `<service>.<namespace>.svc.cluster.local`।
- kube-proxy rules program करता है; सिर्फ़ **Ready** Pods को traffic मिलता है।

### Q6. Service के types बताइए।

| Type | Purpose |
| ---- | ------- |
| **ClusterIP** (default) | सिर्फ़ internal virtual IP |
| **NodePort** | हर Node पर एक port (30000-32767) खोलता है |
| **LoadBalancer** | Cloud load balancer (ELB/NLB) provision करता है |
| **ExternalName** | External name का DNS CNAME |
| **Headless** (`clusterIP: None`) | VIP नहीं; DNS Pod IPs return करता है (StatefulSets के साथ इस्तेमाल) |

### Q7. Imperative vs declarative approach?

- **Imperative**: Kubernetes को step by step बताते हैं क्या करना है: `kubectl create deployment web --image=nginx`, `kubectl scale`, `kubectl edit`।
- **Declarative**: YAML में desired state लिखते हैं और `kubectl apply -f` करते हैं; changes Kubernetes खुद तय करता है।
- Production के लिए declarative बेहतर है: reviewable, version-controlled (Git), repeatable, GitOps friendly।

## Intermediate

### Q8. Rolling update कैसे काम करता है? Rollback कैसे करते हैं?

- Deployment एक **नया ReplicaSet** बनाता है और धीरे-धीरे उसे scale up करता है जबकि पुराने को scale down करता है।
- `strategy.rollingUpdate.maxSurge` (extra Pods allowed) और `maxUnavailable` (कितने Pods down हो सकते हैं) से control होता है।
```bash
kubectl set image deployment/web web=nginx:1.28
kubectl rollout status deployment/web
kubectl rollout history deployment/web
kubectl rollout undo deployment/web            # or --to-revision=2
```
- दूसरी strategy: `Recreate` (सब kill करो, फिर नए start करो, downtime होता है)।

### Q9. Application को scale कैसे करते हैं?

- Manual: `kubectl scale deployment web --replicas=5`, या YAML में `replicas` edit करें।
- Automatic: **HPA** (Horizontal Pod Autoscaler) CPU/memory/custom metrics पर: `kubectl autoscale deployment web --min=2 --max=10 --cpu-percent=70`।
- HPA को metrics-server और Pod **resource requests** set होना चाहिए। Nodes Cluster Autoscaler/Karpenter से scale होते हैं।

### Q10. Liveness, readiness और startup probes समझाइए।

| Probe | कौन सा सवाल | Fail होने पर |
| ----- | ------------------- | ---------- |
| **liveness** | Container ज़िंदा है? | Container **restart** होता है |
| **readiness** | Traffic serve कर सकता है? | Pod Service endpoints से हट जाता है (restart **नहीं**) |
| **startup** | Slow app start हो गया? | Pass होने तक बाकी probes disable; fail = restart |

```yaml
readinessProbe:
  httpGet: { path: /healthz, port: 80 }
  initialDelaySeconds: 5
  periodSeconds: 10
```
- Types: `httpGet`, `tcpSocket`, `exec`, `grpc`।

### Q11. `imagePullPolicy` क्या है?

- `IfNotPresent`: सिर्फ़ तब pull करो जब image Node पर न हो (tagged images का default)।
- `Always`: हमेशा registry check करो (`:latest` या बिना tag का default)।
- `Never`: कभी pull नहीं, सिर्फ़ local image।
- Best practice: specific immutable tags (या digests) इस्तेमाल करें, `:latest` से बचें।

### Q12. Resource requests vs limits?

- **requests**: guaranteed amount; **scheduler** इसी से Pod place करता है।
- **limits**: maximum allowed। CPU limit से ज़्यादा होने पर **throttle** होता है; memory limit से ज़्यादा होने पर container **OOMKilled** हो जाता है।
- QoS classes: **Guaranteed** (requests = limits), **Burstable**, **BestEffort** (कुछ set नहीं; सबसे पहले evict)।
```yaml
resources:
  requests: { cpu: 100m, memory: 128Mi }
  limits:   { cpu: 500m, memory: 256Mi }
```

### Q13. Service Pods को कैसे ढूँढती है और Endpoints क्या हैं?

- Service का `selector` Pod labels से match करता है; control plane **EndpointSlices** maintain करता है जिनमें **Ready** matching Pods के IPs होते हैं।
- अगर Service पर traffic नहीं आ रहा तो check करें: `kubectl get endpoints <svc>` (खाली = selector mismatch या Pods Ready नहीं) और `targetPort` container port के बराबर है।

### Q14. हर DevOps engineer को कौन से kubectl commands आने चाहिए?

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

### Q15. Pod `CrashLoopBackOff` में है। कैसे debug करेंगे?

- मतलब container start होता है, exit हो जाता है, और kubelet exponential back-off (अधिकतम 5 min) के साथ restart करता है।
```bash
kubectl describe pod <pod>             # exit code, reason, last state, events
kubectl logs <pod> --previous          # logs of the crashed container
```
- Exit code 1 = app error; 137 = SIGKILL/**OOMKilled** (memory limit बढ़ाएँ); 139 = segfault; restartPolicy Always के साथ 0 = main process तुरंत exit हो गया।
- दूसरे causes: गलत command/args, missing ConfigMap/Secret/env var, failing liveness probe (बहुत aggressive), DB तक पहुँच नहीं।
- `kubectl run debug --image=busybox -it --rm -- sh` आज़माएँ या command को `sleep` से override करके exec करें।

### Q16. Pod `ImagePullBackOff` / `ErrImagePull` में है। क्या check करेंगे?

```bash
kubectl describe pod <pod>    # Events show the exact pull error
```
- Image name या tag में typo; tag मौजूद नहीं।
- Private registry बिना `imagePullSecrets` के (`kubectl create secret docker-registry` से बनाएँ)।
- EKS/ECR पर: Node IAM role के पास ECR permissions नहीं या token expire हो गया।
- Registry unreachable (network/NAT/DNS) या Docker Hub rate limits।

### Q17. Service बन गई है लेकिन app तक पहुँच नहीं पा रहे। Checks step by step बताइए।

1. `kubectl get pods -l app=web`: Pods Running **और Ready** हैं?
2. `kubectl get endpoints web`: खाली है तो label selector mismatch या Pods Ready नहीं।
3. `port`/`targetPort` को container के असली listening port से check करें।
4. अंदर से test करें: `kubectl exec -it <pod> -- curl web:80`; DNS check करें (`nslookup web`)।
5. `kubectl port-forward pod/<pod> 8080:80` से Pod को सीधे test करें ताकि app बनाम Service अलग हो जाए।
6. NodePort/LoadBalancer के लिए: security groups, NetworkPolicies, Ingress rules।

### Q18. Rolling update अटक गया / नए Pods Ready नहीं हो रहे। क्या होता है और क्या करेंगे?

- Deployment पुराने Pods चलाए रखता है (`maxUnavailable` की वजह से), इसलिए traffic नहीं खोता, लेकिन rollout पूरा नहीं होता (`progressDeadlineSeconds` default 600s के बाद failed mark होता है)।
```bash
kubectl rollout status deployment/web
kubectl describe pod <new-pod> ; kubectl logs <new-pod>
kubectl rollout undo deployment/web
```
- Usual causes: bad image, failing readiness probe, insufficient resources, missing config।

### Q19. Zero-downtime deployments कैसे achieve करते हैं?

- Multiple replicas के साथ `maxUnavailable: 0` और `maxSurge: 1`।
- सही **readiness probe** ताकि traffic सिर्फ़ ready Pods को जाए।
- `preStop` hook / `terminationGracePeriodSeconds` ताकि in-flight requests पूरी हों और app SIGTERM handle करे।
- Voluntary disruptions (drains, upgrades) के लिए **PodDisruptionBudget**।

### Q20. Pod बार-बार `OOMKilled` हो रहा है या CPU low होने पर भी app slow है। Tune कैसे करेंगे?

- `kubectl describe pod` में `Reason: OOMKilled`, exit code 137 दिखता है। `kubectl top pod` या Prometheus से actual usage देखें, फिर memory **limit** बढ़ाएँ और request को typical usage के पास रखें।
- Low CPU दिखने पर भी slow app में बहुत कम CPU limit से **CPU throttling** हो सकती है (`container_cpu_cfs_throttled_*` metrics देखें); CPU limit बढ़ाएँ या हटा दें, sensible request रखें।
- Namespace-level guardrails के लिए HPA/VPA और `LimitRange`/`ResourceQuota` इस्तेमाल करें।
