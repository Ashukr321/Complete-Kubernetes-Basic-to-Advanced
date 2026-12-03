# Kubernetes in Action – Diving into the Core Concepts

**विषय-सूची**

1. [परिचय](#1-परिचय)
2. [Kubernetes आपका Infrastructure manage नहीं करता](#2-kubernetes-आपका-infrastructure-manage-नहीं-करता)
3. [ज़रूरी Setup & Installation Steps](#3-ज़रूरी-setup--installation-steps)
4. [macOS Setup](#4-macos-setup)
5. [Windows Setup](#5-windows-setup)
6. [Kubernetes Objects (Resources) को समझना](#6-kubernetes-objects-resources-को-समझना)
7. ["Deployment" Object](#7-deployment-object)
8. [पहला Deployment – Imperative Approach](#8-पहला-deployment--imperative-approach)
9. [kubectl: पर्दे के पीछे](#9-kubectl-पर्दे-के-पीछे)
10. ["Service" Object](#10-service-object)
11. [Deployment को Service के साथ Expose करना](#11-deployment-को-service-के-साथ-expose-करना)
12. [Containers को Restart करना](#12-containers-को-restart-करना)
13. [Scaling in Action](#13-scaling-in-action)
14. [Deployments को Update करना](#14-deployments-को-update-करना)
15. [Deployment Rollbacks & History](#15-deployment-rollbacks--history)
16. [Imperative vs Declarative Approach](#16-imperative-vs-declarative-approach)
17. [Deployment Configuration File बनाना](#17-deployment-configuration-file-बनाना)
18. [Pod और Container Specs जोड़ना](#18-pod-और-container-specs-जोड़ना)
19. [Labels & Selectors के साथ काम करना](#19-labels--selectors-के-साथ-काम-करना)
20. [Service को Declaratively बनाना](#20-service-को-declaratively-बनाना)
21. [Resources को Update & Delete करना](#21-resources-को-update--delete-करना)
22. [Multiple vs Single Config Files](#22-multiple-vs-single-config-files)
23. [Labels & Selectors पर और](#23-labels--selectors-पर-और)
24. [Liveness Probes](#24-liveness-probes)
25. [Configuration Options पर एक Closer Look](#25-configuration-options-पर-एक-closer-look)
26. [Summary](#26-summary)
27. [Resources](#27-resources)

---

## 1. परिचय

Getting Started में सिर्फ़ theory थी। यह section **hands-on** है:
- एक local cluster (Minikube) + `kubectl` set up करेंगे।
- K8s **objects** (Pod, Deployment, Service) सीखेंगे।
- App को पहले **imperatively** (commands से), फिर **declaratively** (YAML files से) deploy करेंगे।
- उसे scale, update, roll back और health-check करेंगे।

---

## 2. Kubernetes आपका Infrastructure manage नहीं करता

Getting Started का recap – कुछ भी deploy करने से पहले आपको एक **cluster** चाहिए:

```
What WE need to provide                 What K8s will do
───────────────────────                 ────────────────
Cluster (master + worker nodes)    →    Create & manage Pods (objects)
K8s software on nodes (kubelet…)   →    Monitor, restart, scale them
kubectl on our machine             →    Talk to the API server
```

- **Production:** managed cluster (AWS EKS, AKS, GKE) या खुद बनाया हुआ (kubeadm, kops)।
- **Learning/dev:** **Minikube** – आपके laptop पर VM/container के अंदर एक single-node cluster (master + worker एक ही node पर)।

---

## 3. ज़रूरी Setup & Installation Steps

| Tool | Purpose |
| ---- | ------- |
| **kubectl** | CLI जो cluster के API server को commands भेजता है। *किसी भी* cluster (local या cloud) के लिए चाहिए। |
| **Minikube** | Local dev cluster बनाता है। |
| **Driver** (Docker / Hyper-V / VirtualBox) | Minikube node को container या VM के अंदर चलाता है। **Docker** सबसे आसान driver है। |

Docs: https://kubernetes.io/docs/tasks/tools/ · https://minikube.sigs.k8s.io/docs/start/

---

## 4. macOS Setup

```bash
brew install kubectl
brew install minikube
minikube start --driver=docker   # Docker Desktop must be running
minikube status
kubectl get nodes
```

---

## 5. Windows Setup

Prerequisite: **Docker Desktop** installed और running हो (या Hyper-V enabled हो)।

```powershell
winget install -e --id Kubernetes.kubectl
```

```powershell
winget install -e --id Kubernetes.minikube
```

एक **नया** terminal खोलिए (ताकि PATH update हो जाए), फिर:

```powershell
minikube start --driver=docker
```

```powershell
minikube status
```

```powershell
kubectl get nodes
```

काम की चीज़ें:
- `minikube dashboard` – cluster का web UI।
- `minikube stop` / `minikube delete` – cluster को stop / पूरी तरह wipe करना।
- Alternative: Docker Desktop → Settings → Kubernetes → *Enable Kubernetes* (यह भी `kubectl` के साथ काम करता है)।

---

## 6. Kubernetes Objects (Resources) को समझना

Kubernetes **objects** के साथ काम करता है – आप उन्हें create करते हैं, K8s उन्हें ज़िंदा कर देता है।
Main objects: **Pod, Deployment, Service, Volume**, ConfigMap, Secret, Namespace…

इन्हें दो तरीक़ों से बनाते हैं: **imperatively** (`kubectl create …`) या **declaratively** (`kubectl apply -f file.yaml`)।

### Pod object
- K8s जिस सबसे छोटे unit के साथ interact करता है।
- **एक या ज़्यादा containers** चलाता है (आम तौर पर एक)।
- Pods अपने containers के बीच resources (जैसे volumes) share करते हैं।
- हर Pod को by default एक **cluster-internal IP** मिलता है; एक ही Pod के containers `localhost` के ज़रिए बात करते हैं।
- Pods **ephemeral** होते हैं: जब Pod replace या remove होता है, उसका data चला जाता है (volumes इस्तेमाल न करें तो) और IP बदल जाता है।

> आप आम तौर पर Pods सीधे create नहीं करते – आप एक **Deployment** (controller) से उन्हें manage करवाते हैं।

---

## 7. "Deployment" Object

एक **Deployment** एक या ज़्यादा Pods को control करता है:
- आप एक **desired state** set करते हैं (कौन सी image, कितनी replicas) → K8s उसे पूरा करता है।
- Pods को उन worker nodes पर रखता है जिनके पास enough resources हों।
- इसे **pause, delete, roll back** किया जा सकता है।
- इसे **scale** किया जा सकता है (manually या autoscaling से)।
- पर्दे के पीछे एक **ReplicaSet** बनाता है जो N Pod copies को ज़िंदा रखता है।

```
Deployment ──manages──► ReplicaSet ──manages──► Pod, Pod, Pod
```

---

## 8. पहला Deployment – Imperative Approach

K8s को registry (Docker Hub आदि) से **image** चाहिए – वह आपके laptop की सिर्फ़-local image इस्तेमाल नहीं कर सकता (आम तौर पर)।

```powershell
# 1. build & push the app image
docker build -t <dockerhub-user>/kub-first-app .
docker push <dockerhub-user>/kub-first-app
```

```powershell
# 2. create the deployment
kubectl create deployment first-app --image=<dockerhub-user>/kub-first-app
```

```powershell
kubectl get deployments
kubectl get pods
minikube dashboard
```

आम ग़लती: `--image=kub-first-app` (सिर्फ़ local) → Pod status `ErrImagePull` / `ImagePullBackOff`।

---

## 9. kubectl: पर्दे के पीछे

```
kubectl create deployment …
      │  (sends object spec)
      ▼
Master Node: API Server → stores in etcd
      │
Scheduler: picks the best worker node for the new Pod
      │
Worker Node: kubelet pulls image, starts the container inside a Pod
```

`kubectl` सिर्फ़ एक client है — असली काम cluster का control plane करता है।

---

## 10. "Service" Object

Pods के IPs **बदलते रहते हैं और cluster-internal** होते हैं। एक **Service**:
- Pods को group करती है और उन्हें एक **stable IP / DNS name** देती है।
- उन Pods के बीच traffic को **load-balance** करती है।
- Pods को cluster के **बाहर** expose कर सकती है।

| Service type | कहाँ से reachable |
| ------------ | ----------------- |
| `ClusterIP` (default) | सिर्फ़ cluster के अंदर |
| `NodePort` | हर worker node का `<node-IP>:<port>` |
| `LoadBalancer` | Cloud load balancer के ज़रिए External IP (Minikube इसे emulate करता है) |

---

## 11. Deployment को Service के साथ Expose करना

```powershell
kubectl expose deployment first-app --type=LoadBalancer --port=8080
```

```powershell
kubectl get services
```

Minikube पर `EXTERNAL-IP` `<pending>` ही रहता है, इसलिए यह इस्तेमाल करें:

```powershell
minikube service first-app
```

→ आपकी app का URL खुल जाता है।

---

## 12. Containers को Restart करना

अगर container crash हो जाए (जैसे app `process.exit()` call करे), तो Deployment उसे **automatically restart कर देता है**।

```powershell
kubectl get pods    # RESTARTS column increases; status may show CrashLoopBackOff
```

K8s restarts के बीच **बढ़ता हुआ back-off delay** इस्तेमाल करता है, ताकि ख़राब app तेज़ी से endlessly loop न करे।

---

## 13. Scaling in Action

```powershell
kubectl scale deployment/first-app --replicas=3
```

```powershell
kubectl get pods    # 3 pods; Service load-balances between them
```

अगर एक Pod crash हो जाए, बाक़ी traffic serve करते रहते हैं। वापस scale करने के लिए `--replicas=1` इस्तेमाल करें।

---

## 14. Deployments को Update करना

नया code → **नए tag के साथ** build/push करें (K8s तभी दोबारा pull करता है जब image name/tag बदले):

```powershell
docker build -t <dockerhub-user>/kub-first-app:2 .
docker push <dockerhub-user>/kub-first-app:2
```

```powershell
kubectl set image deployment/first-app kub-first-app=<dockerhub-user>/kub-first-app:2
```

```powershell
kubectl rollout status deployment/first-app
```

`kub-first-app=` **container name** है (`kubectl describe deployment first-app` से मिलता है)। पुराने Pods तभी replace होते हैं जब नए running हो जाएँ (**rolling update**, कोई downtime नहीं)।

---

## 15. Deployment Rollbacks & History

```powershell
kubectl rollout history deployment/first-app                # list revisions
kubectl rollout history deployment/first-app --revision=3   # details of one
kubectl rollout undo deployment/first-app                   # back to previous
kubectl rollout undo deployment/first-app --to-revision=1   # to specific one
```

यह तब काम आता है जब कोई broken image (जैसे non-existent tag) rollout को अटका देती है।

Clean up:

```powershell
kubectl delete service first-app
kubectl delete deployment first-app
```

---

## 16. Imperative vs Declarative Approach

| Imperative | Declarative |
| ---------- | ----------- |
| `kubectl create deployment …`, `kubectl expose …` | `kubectl apply -f config.yaml` |
| आप K8s को **हर step** बताते हैं | आप **desired end state** describe करते हैं, steps K8s ख़ुद निकालता है |
| `docker run` जैसा | `docker-compose.yaml` जैसा |
| Repeat / review करना मुश्किल | Config files **Git** में → repeatable, reviewable, shareable |

Real projects **declarative** इस्तेमाल करते हैं।

---

## 17. Deployment Configuration File बनाना

`deployment.yaml` – minimal shape:

```yaml
apiVersion: apps/v1        # from the docs, per object kind
kind: Deployment
metadata:
  name: second-app-deployment
spec:                      # spec of the Deployment
  replicas: 1
  # selector + template come next (198/199)
```

---

## 18. Pod और Container Specs जोड़ना

`template` उन **Pods** को describe करता है जो Deployment बनाता है (हमेशा Pods, इसलिए `kind` की ज़रूरत नहीं):

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: second-app-deployment
spec:
  replicas: 1
  selector:
    matchLabels:
      app: second-app
      tier: backend
  template:
    metadata:
      labels:
        app: second-app
        tier: backend
    spec:                    # spec of the Pod
      containers:
        - name: second-node
          image: <dockerhub-user>/kub-first-app:2
        # - name: another-container
        #   image: ...
```

```powershell
kubectl apply -f deployment.yaml
```

---

## 19. Labels & Selectors के साथ काम करना

- **Labels** = objects पर key/value tags (`app: second-app`, `tier: backend`)। Keys आप कुछ भी रख सकते हैं।
- **Selectors** = एक object दूसरे objects को कैसे ढूँढता है (Deployment → अपने Pods, Service → अपने Pods)।
- Deployment का `selector.matchLabels` Pod template के labels से **match होना चाहिए** — वरना `apply` fail हो जाता है।

```yaml
selector:
  matchLabels:          # all labels must match
    app: second-app
    tier: backend
```

---

## 20. Service को Declaratively बनाना

`service.yaml`:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: backend
spec:
  selector:              # Service selector: plain key/values (no matchLabels)
    app: second-app
  ports:
    - protocol: TCP
      port: 80           # port exposed by the Service
      targetPort: 8080   # port the container listens on
  type: LoadBalancer
```

```powershell
kubectl apply -f service.yaml
```

```powershell
minikube service backend
```

---

## 21. Resources को Update & Delete करना

**Update:** YAML edit करें (जैसे `replicas: 3` या नया image tag) → `kubectl apply -f deployment.yaml` दोबारा चलाएँ। K8s सिर्फ़ difference apply करता है।

**Delete:**

```powershell
kubectl delete -f deployment.yaml -f service.yaml
```

(या फिर `kubectl delete deployment second-app-deployment` भी चलेगा – दोनों काम करते हैं।)

---

## 22. Multiple vs Single Config Files

Objects को एक ही file में `---` से अलग करके combine कर सकते हैं:

```yaml
apiVersion: v1
kind: Service
# ...
---
apiVersion: apps/v1
kind: Deployment
# ...
```

- **Service को पहले** रखें – objects ऊपर से नीचे create होते हैं, और Service बाद में बने matching Pods को भी pick कर लेती है।
- Single file = एक command; multiple files = छोटी, manage करने में आसान। दोनों ठीक हैं।

---

## 23. Labels & Selectors पर और

`matchExpressions` = ज़्यादा powerful selection:

```yaml
selector:
  matchExpressions:
    - { key: app, operator: In, values: [second-app, first-app] }
    # operators: In, NotIn, Exists, DoesNotExist
```

Labels `kubectl` के साथ भी काम करते हैं:

```powershell
kubectl delete deployments,services -l group=example
```

इसे इस्तेमाल करने के लिए हर object के `metadata.labels` के अंदर `group: example` जोड़ें।

---

## 24. Liveness Probes

By default K8s सिर्फ़ इतना जानता है कि **process** crash हुआ या नहीं। **Liveness probe** check करता है कि app सच में **healthy** है या नहीं; fail होने पर container restart हो जाता है।

```yaml
containers:
  - name: second-node
    image: <dockerhub-user>/kub-first-app:2
    livenessProbe:
      httpGet:
        path: /             # endpoint that returns 2xx/3xx when healthy
        port: 8080
      periodSeconds: 10      # check every 10s
      initialDelaySeconds: 5 # wait before first check
```

(साथ में: `readinessProbe` = क्या यह Pod अभी traffic receive करे?)

---

## 25. Configuration Options पर एक Closer Look

Common container options:

```yaml
containers:
  - name: second-node
    image: <dockerhub-user>/kub-first-app:2
    imagePullPolicy: Always   # always re-pull, even if tag unchanged (e.g. :latest)
    # IfNotPresent | Never
    ports:
      - containerPort: 8080
    env:
      - name: STORY_FOLDER
        value: story
    resources:
      requests: { cpu: "100m", memory: "128Mi" }
      limits:   { cpu: "500m", memory: "256Mi" }
```

Full reference: https://kubernetes.io/docs/reference/kubernetes-api/ — या `kubectl explain deployment.spec.template.spec.containers`।

---

## 26. Summary

- K8s को एक cluster चाहिए जो आप provide करते हैं → locally **Minikube** + **kubectl**।
- **Objects**: Pod (containers चलाता है) → **Deployment** manage करता है (desired state, scaling, updates, rollbacks) → **Service** expose करती है (stable address + load balancing)।
- **Imperative**: `kubectl create / expose / scale / set image / rollout undo`।
- **Declarative** (preferred): YAML + `kubectl apply -f`; **labels & selectors** objects को link करते हैं।
- K8s **self-heal** करता है (containers restart करता है) और **liveness probes** "running but broken" apps को पकड़ते हैं।

### kubectl cheat sheet

| Command | क्या करता है |
| ------- | ---- |
| `kubectl get pods,deployments,services` | Objects की list |
| `kubectl describe pod <name>` | Details & events (debug के लिए!) |
| `kubectl logs <pod>` | Container logs |
| `kubectl apply -f file.yaml` | File से Create / update |
| `kubectl delete -f file.yaml` | File से Delete |
| `kubectl scale deployment/<n> --replicas=3` | Scale |
| `kubectl set image deployment/<n> <container>=<image:tag>` | Image update |
| `kubectl rollout status/history/undo deployment/<n>` | Rollouts |
| `minikube service <svc>` | Service को browser में खोलना |

---

## 27. Resources

- Objects overview: https://kubernetes.io/docs/concepts/overview/working-with-objects/
- Deployments: https://kubernetes.io/docs/concepts/workloads/controllers/deployment/
- Services: https://kubernetes.io/docs/concepts/services-networking/service/
- Labels & selectors: https://kubernetes.io/docs/concepts/overview/working-with-objects/labels/
- Probes: https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/
- Imperative vs declarative: https://kubernetes.io/docs/concepts/overview/working-with-objects/object-management/
