# Kubernetes in Action – Diving into the Core Concepts

**Contents**

1. [Introduction](#1-introduction)
2. [Kubernetes aapka Infrastructure manage NAHI karta](#2-kubernetes-aapka-infrastructure-manage-nahi-karta)
3. [Zaroori Setup & Installation Steps](#3-zaroori-setup--installation-steps)
4. [macOS Setup](#4-macos-setup)
5. [Windows Setup](#5-windows-setup)
6. [Kubernetes Objects (Resources) ko samajhna](#6-kubernetes-objects-resources-ko-samajhna)
7. ["Deployment" Object](#7-deployment-object)
8. [Pehla Deployment – Imperative Approach](#8-pehla-deployment--imperative-approach)
9. [kubectl: Parde ke Peeche](#9-kubectl-parde-ke-peeche)
10. ["Service" Object](#10-service-object)
11. [Deployment ko Service ke saath Expose karna](#11-deployment-ko-service-ke-saath-expose-karna)
12. [Containers ko Restart karna](#12-containers-ko-restart-karna)
13. [Scaling in Action](#13-scaling-in-action)
14. [Deployments ko Update karna](#14-deployments-ko-update-karna)
15. [Deployment Rollbacks & History](#15-deployment-rollbacks--history)
16. [Imperative vs Declarative Approach](#16-imperative-vs-declarative-approach)
17. [Deployment Configuration File banana](#17-deployment-configuration-file-banana)
18. [Pod aur Container Specs add karna](#18-pod-aur-container-specs-add-karna)
19. [Labels & Selectors ke saath kaam karna](#19-labels--selectors-ke-saath-kaam-karna)
20. [Service ko Declaratively banana](#20-service-ko-declaratively-banana)
21. [Resources ko Update & Delete karna](#21-resources-ko-update--delete-karna)
22. [Multiple vs Single Config Files](#22-multiple-vs-single-config-files)
23. [Labels & Selectors par aur](#23-labels--selectors-par-aur)
24. [Liveness Probes](#24-liveness-probes)
25. [Configuration Options par ek Closer Look](#25-configuration-options-par-ek-closer-look)
26. [Summary](#26-summary)
27. [Resources](#27-resources)

---

## 1. Introduction

Getting Started mein sirf theory thi. Ye section **hands-on** hai:
- Ek local cluster (Minikube) + `kubectl` set up karenge.
- K8s **objects** (Pod, Deployment, Service) seekhenge.
- App ko pehle **imperatively** (commands se), phir **declaratively** (YAML files se) deploy karenge.
- Use scale, update, roll back aur health-check karenge.

---

## 2. Kubernetes aapka Infrastructure manage NAHI karta

Getting Started ka recap – kuch bhi deploy karne se pehle aapko ek **cluster** chahiye:

```
What WE need to provide                 What K8s will do
───────────────────────                 ────────────────
Cluster (master + worker nodes)    →    Create & manage Pods (objects)
K8s software on nodes (kubelet…)   →    Monitor, restart, scale them
kubectl on our machine             →    Talk to the API server
```

- **Production:** managed cluster (AWS EKS, AKS, GKE) ya khud banaya hua (kubeadm, kops).
- **Learning/dev:** **Minikube** – aapke laptop par VM/container ke andar ek single-node cluster (master + worker same node par).

---

## 3. Zaroori Setup & Installation Steps

| Tool | Purpose |
| ---- | ------- |
| **kubectl** | CLI jo cluster ke API server ko commands bhejta hai. *Kisi bhi* cluster (local ya cloud) ke liye chahiye. |
| **Minikube** | Local dev cluster banata hai. |
| **Driver** (Docker / Hyper-V / VirtualBox) | Minikube node ko container ya VM ke andar chalata hai. **Docker** sabse aasaan driver hai. |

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

Prerequisite: **Docker Desktop** installed aur running ho (ya Hyper-V enabled ho).

```powershell
winget install -e --id Kubernetes.kubectl
```

```powershell
winget install -e --id Kubernetes.minikube
```

Ek **naya** terminal kholiye (taaki PATH update ho jaye), phir:

```powershell
minikube start --driver=docker
```

```powershell
minikube status
```

```powershell
kubectl get nodes
```

Kaam ki cheezein:
- `minikube dashboard` – cluster ka web UI.
- `minikube stop` / `minikube delete` – cluster ko stop / puri tarah wipe karna.
- Alternative: Docker Desktop → Settings → Kubernetes → *Enable Kubernetes* (ye bhi `kubectl` ke saath kaam karta hai).

---

## 6. Kubernetes Objects (Resources) ko samajhna

Kubernetes **objects** ke saath kaam karta hai – aap unhe create karte ho, K8s unhe zinda kar deta hai.
Main objects: **Pod, Deployment, Service, Volume**, ConfigMap, Secret, Namespace…

Inhe do tareeke se banate hain: **imperatively** (`kubectl create …`) ya **declaratively** (`kubectl apply -f file.yaml`).

### Pod object
- K8s jis sabse chhote unit ke saath interact karta hai.
- **Ek ya zyada containers** chalata hai (aam taur par ek).
- Pods apne containers ke beech resources (jaise volumes) share karte hain.
- Har Pod ko by default ek **cluster-internal IP** milta hai; same Pod ke containers `localhost` ke through baat karte hain.
- Pods **ephemeral** hote hain: jab Pod replace ya remove hota hai, uska data chala jata hai (volumes use na karein to) aur IP badal jata hai.

> Aap aam taur par Pods seedhe create nahi karte – aap ek **Deployment** (controller) se unhe manage karwate ho.

---

## 7. "Deployment" Object

Ek **Deployment** ek ya zyada Pods ko control karta hai:
- Aap ek **desired state** set karte ho (kaun si image, kitni replicas) → K8s use poora karta hai.
- Pods ko un worker nodes par rakhta hai jinke paas enough resources hon.
- Ise **pause, delete, roll back** kiya ja sakta hai.
- Ise **scale** kiya ja sakta hai (manually ya autoscaling se).
- Parde ke peeche ek **ReplicaSet** banata hai jo N Pod copies ko zinda rakhta hai.

```
Deployment ──manages──► ReplicaSet ──manages──► Pod, Pod, Pod
```

---

## 8. Pehla Deployment – Imperative Approach

K8s ko registry (Docker Hub etc.) se **image** chahiye – wo aapke laptop ki sirf-local image use nahi kar sakta (aam taur par).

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

Aam galti: `--image=kub-first-app` (sirf local) → Pod status `ErrImagePull` / `ImagePullBackOff`.

---

## 9. kubectl: Parde ke Peeche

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

`kubectl` sirf ek client hai — asli kaam cluster ka control plane karta hai.

---

## 10. "Service" Object

Pods ke IPs **badalte rehte hain aur cluster-internal** hote hain. Ek **Service**:
- Pods ko group karta hai aur unhe ek **stable IP / DNS name** deta hai.
- Un Pods ke beech traffic ko **load-balance** karta hai.
- Pods ko cluster ke **bahar** expose kar sakta hai.

| Service type | Kahan se reachable |
| ------------ | ------------------ |
| `ClusterIP` (default) | Sirf cluster ke andar |
| `NodePort` | Har worker node ka `<node-IP>:<port>` |
| `LoadBalancer` | Cloud load balancer ke through External IP (Minikube ise emulate karta hai) |

---

## 11. Deployment ko Service ke saath Expose karna

```powershell
kubectl expose deployment first-app --type=LoadBalancer --port=8080
```

```powershell
kubectl get services
```

Minikube par `EXTERNAL-IP` `<pending>` hi rehta hai, isliye ye use karein:

```powershell
minikube service first-app
```

→ aapki app ka URL khul jata hai.

---

## 12. Containers ko Restart karna

Agar container crash ho jaye (jaise app `process.exit()` call kare), to Deployment use **automatically restart kar deta hai**.

```powershell
kubectl get pods    # RESTARTS column increases; status may show CrashLoopBackOff
```

K8s restarts ke beech **badhta hua back-off delay** use karta hai, taaki kharab app tez speed se endlessly loop na kare.

---

## 13. Scaling in Action

```powershell
kubectl scale deployment/first-app --replicas=3
```

```powershell
kubectl get pods    # 3 pods; Service load-balances between them
```

Agar ek Pod crash ho jaye, baaki traffic serve karte rehte hain. Wapas scale karne ke liye `--replicas=1` use karein.

---

## 14. Deployments ko Update karna

Naya code → **naye tag ke saath** build/push karein (K8s tabhi dobara pull karta hai jab image name/tag badle):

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

`kub-first-app=` **container name** hai (`kubectl describe deployment first-app` se milta hai). Purane Pods tabhi replace hote hain jab naye running ho jayein (**rolling update**, koi downtime nahi).

---

## 15. Deployment Rollbacks & History

```powershell
kubectl rollout history deployment/first-app                # list revisions
kubectl rollout history deployment/first-app --revision=3   # details of one
kubectl rollout undo deployment/first-app                   # back to previous
kubectl rollout undo deployment/first-app --to-revision=1   # to specific one
```

Ye tab kaam aata hai jab koi broken image (jaise non-existent tag) rollout ko atka deti hai.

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
| Aap K8s ko **har step** batate ho | Aap **desired end state** describe karte ho, steps K8s khud nikalta hai |
| `docker run` jaisa | `docker-compose.yaml` jaisa |
| Repeat / review karna mushkil | Config files **Git** mein → repeatable, reviewable, shareable |

Real projects **declarative** use karte hain.

---

## 17. Deployment Configuration File banana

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

## 18. Pod aur Container Specs add karna

`template` un **Pods** ko describe karta hai jo Deployment banata hai (hamesha Pods, isliye `kind` ki zarurat nahi):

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

## 19. Labels & Selectors ke saath kaam karna

- **Labels** = objects par key/value tags (`app: second-app`, `tier: backend`). Keys aap kuch bhi rakh sakte ho.
- **Selectors** = ek object doosre objects ko kaise dhundhta hai (Deployment → apne Pods, Service → apne Pods).
- Deployment ka `selector.matchLabels` Pod template ke labels se **match hona chahiye** — warna `apply` fail ho jata hai.

```yaml
selector:
  matchLabels:          # all labels must match
    app: second-app
    tier: backend
```

---

## 20. Service ko Declaratively banana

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

## 21. Resources ko Update & Delete karna

**Update:** YAML edit karein (jaise `replicas: 3` ya naya image tag) → `kubectl apply -f deployment.yaml` dobara chalayein. K8s sirf difference apply karta hai.

**Delete:**

```powershell
kubectl delete -f deployment.yaml -f service.yaml
```

(Ya phir `kubectl delete deployment second-app-deployment` bhi chalega – dono kaam karte hain.)

---

## 22. Multiple vs Single Config Files

Objects ko ek hi file mein `---` se alag karke combine kar sakte hain:

```yaml
apiVersion: v1
kind: Service
# ...
---
apiVersion: apps/v1
kind: Deployment
# ...
```

- **Service ko pehle** rakhein – objects upar se neeche create hote hain, aur Service baad mein bane matching Pods ko bhi pick kar leta hai.
- Single file = ek command; multiple files = chhoti, manage karne mein aasaan. Dono theek hain.

---

## 23. Labels & Selectors par aur

`matchExpressions` = zyada powerful selection:

```yaml
selector:
  matchExpressions:
    - { key: app, operator: In, values: [second-app, first-app] }
    # operators: In, NotIn, Exists, DoesNotExist
```

Labels `kubectl` ke saath bhi kaam karte hain:

```powershell
kubectl delete deployments,services -l group=example
```

Isse use karne ke liye har object ke `metadata.labels` ke andar `group: example` add karein.

---

## 24. Liveness Probes

By default K8s sirf itna jaanta hai ki **process** crash hua ya nahi. **Liveness probe** check karta hai ki app sach mein **healthy** hai ya nahi; fail hone par container restart ho jata hai.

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

(Saath mein: `readinessProbe` = kya ye Pod abhi traffic receive kare?)

---

## 25. Configuration Options par ek Closer Look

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

Full reference: https://kubernetes.io/docs/reference/kubernetes-api/ — ya `kubectl explain deployment.spec.template.spec.containers`.

---

## 26. Summary

- K8s ko ek cluster chahiye jo aap provide karte ho → locally **Minikube** + **kubectl**.
- **Objects**: Pod (containers chalata hai) → **Deployment** manage karta hai (desired state, scaling, updates, rollbacks) → **Service** expose karti hai (stable address + load balancing).
- **Imperative**: `kubectl create / expose / scale / set image / rollout undo`.
- **Declarative** (preferred): YAML + `kubectl apply -f`; **labels & selectors** objects ko link karte hain.
- K8s **self-heal** karta hai (containers restart karta hai) aur **liveness probes** "running but broken" apps ko pakadte hain.

### kubectl cheat sheet

| Command | Kya karta hai |
| ------- | ---- |
| `kubectl get pods,deployments,services` | Objects ki list |
| `kubectl describe pod <name>` | Details & events (debug ke liye!) |
| `kubectl logs <pod>` | Container logs |
| `kubectl apply -f file.yaml` | File se Create / update |
| `kubectl delete -f file.yaml` | File se Delete |
| `kubectl scale deployment/<n> --replicas=3` | Scale |
| `kubectl set image deployment/<n> <container>=<image:tag>` | Image update |
| `kubectl rollout status/history/undo deployment/<n>` | Rollouts |
| `minikube service <svc>` | Service ko browser mein kholna |

---

## 27. Resources

- Objects overview: https://kubernetes.io/docs/concepts/overview/working-with-objects/
- Deployments: https://kubernetes.io/docs/concepts/workloads/controllers/deployment/
- Services: https://kubernetes.io/docs/concepts/services-networking/service/
- Labels & selectors: https://kubernetes.io/docs/concepts/overview/working-with-objects/labels/
- Probes: https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/
- Imperative vs declarative: https://kubernetes.io/docs/concepts/overview/working-with-objects/object-management/
