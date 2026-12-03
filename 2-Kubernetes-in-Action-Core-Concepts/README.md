# Kubernetes in Action – Diving into the Core Concepts

**Contents**

1. [Introduction](#1-introduction)
2. [Kubernetes does NOT manage your Infrastructure](#2-kubernetes-does-not-manage-your-infrastructure)
3. [Required Setup & Installation Steps](#3-required-setup--installation-steps)
4. [macOS Setup](#4-macos-setup)
5. [Windows Setup](#5-windows-setup)
6. [Understanding Kubernetes Objects (Resources)](#6-understanding-kubernetes-objects-resources)
7. [The "Deployment" Object](#7-the-deployment-object)
8. [A First Deployment – Imperative Approach](#8-a-first-deployment--imperative-approach)
9. [kubectl: Behind The Scenes](#9-kubectl-behind-the-scenes)
10. [The "Service" Object](#10-the-service-object)
11. [Exposing a Deployment with a Service](#11-exposing-a-deployment-with-a-service)
12. [Restarting Containers](#12-restarting-containers)
13. [Scaling in Action](#13-scaling-in-action)
14. [Updating Deployments](#14-updating-deployments)
15. [Deployment Rollbacks & History](#15-deployment-rollbacks--history)
16. [Imperative vs Declarative Approach](#16-imperative-vs-declarative-approach)
17. [Creating a Deployment Configuration File](#17-creating-a-deployment-configuration-file)
18. [Adding Pod and Container Specs](#18-adding-pod-and-container-specs)
19. [Working with Labels & Selectors](#19-working-with-labels--selectors)
20. [Creating a Service Declaratively](#20-creating-a-service-declaratively)
21. [Updating & Deleting Resources](#21-updating--deleting-resources)
22. [Multiple vs Single Config Files](#22-multiple-vs-single-config-files)
23. [More on Labels & Selectors](#23-more-on-labels--selectors)
24. [Liveness Probes](#24-liveness-probes)
25. [A Closer Look at the Configuration Options](#25-a-closer-look-at-the-configuration-options)
26. [Summary](#26-summary)
27. [Resources](#27-resources)

---

## 1. Introduction

The Getting Started notes were theory. This section is **hands-on**:
- Set up a local cluster (Minikube) + `kubectl`.
- Learn K8s **objects** (Pod, Deployment, Service).
- Deploy an app first **imperatively** (commands), then **declaratively** (YAML files).
- Scale, update, roll back, and health-check it.

---

## 2. Kubernetes does NOT manage your Infrastructure

Recap from Getting Started – before you can deploy anything you need a **cluster**:

```
What WE need to provide                 What K8s will do
───────────────────────                 ────────────────
Cluster (master + worker nodes)    →    Create & manage Pods (objects)
K8s software on nodes (kubelet…)   →    Monitor, restart, scale them
kubectl on our machine             →    Talk to the API server
```

- **Production:** a managed cluster (AWS EKS, AKS, GKE) or self-made (kubeadm, kops).
- **Learning/dev:** **Minikube** – a single-node cluster inside a VM/container on your laptop (master + worker on the same node).

---

## 3. Required Setup & Installation Steps

| Tool | Purpose |
| ---- | ------- |
| **kubectl** | CLI that sends commands to a cluster's API server. Needed for *any* cluster (local or cloud). |
| **Minikube** | Creates a local dev cluster. |
| **Driver** (Docker / Hyper-V / VirtualBox) | Minikube runs the node inside a container or VM. **Docker** is the easiest driver. |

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

Prerequisite: **Docker Desktop** installed and running (or Hyper-V enabled).

```powershell
winget install -e --id Kubernetes.kubectl
```

```powershell
winget install -e --id Kubernetes.minikube
```

Open a **new** terminal (so PATH updates), then:

```powershell
minikube start --driver=docker
```

```powershell
minikube status
```

```powershell
kubectl get nodes
```

Useful:
- `minikube dashboard` – web UI of the cluster.
- `minikube stop` / `minikube delete` – stop / wipe the cluster.
- Alternative: Docker Desktop → Settings → Kubernetes → *Enable Kubernetes* (also works with `kubectl`).

---

## 6. Understanding Kubernetes Objects (Resources)

Kubernetes works with **objects** – you create them, K8s brings them to life.
Main objects: **Pod, Deployment, Service, Volume**, ConfigMap, Secret, Namespace…

Create them two ways: **imperatively** (`kubectl create …`) or **declaratively** (`kubectl apply -f file.yaml`).

### The Pod object
- Smallest unit K8s interacts with.
- Runs **one or more containers** (usually one).
- Pods share resources (e.g. volumes) between their containers.
- Each Pod gets a **cluster-internal IP** by default; containers in the same Pod talk via `localhost`.
- Pods are **ephemeral**: when a Pod is replaced or removed, its data is lost (unless using volumes) and its IP changes.

> You normally don't create Pods directly – you let a **Deployment** (controller) manage them.

---

## 7. The "Deployment" Object

A **Deployment** controls one or more Pods:
- You set a **desired state** (which image, how many replicas) → K8s makes it happen.
- Places Pods on worker nodes with enough resources.
- Can be **paused, deleted, rolled back**.
- Can be **scaled** (manually or via autoscaling).
- Creates a **ReplicaSet** behind the scenes that keeps N Pod copies alive.

```
Deployment ──manages──► ReplicaSet ──manages──► Pod, Pod, Pod
```

---

## 8. A First Deployment – Imperative Approach

K8s needs an **image from a registry** (Docker Hub etc.) – it can't use a local-only image from your laptop (in general).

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

Typical mistake: `--image=kub-first-app` (local only) → Pod status `ErrImagePull` / `ImagePullBackOff`.

---

## 9. kubectl: Behind The Scenes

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

`kubectl` is only a client — the cluster's control plane does the real work.

---

## 10. The "Service" Object

Pods have **changing, cluster-internal** IPs. A **Service**:
- Groups Pods and gives them a **stable IP / DNS name**.
- **Load-balances** traffic across those Pods.
- Can expose Pods **outside** the cluster.

| Service type | Reachable from |
| ------------ | -------------- |
| `ClusterIP` (default) | Inside the cluster only |
| `NodePort` | `<node-IP>:<port>` of each worker node |
| `LoadBalancer` | External IP via cloud load balancer (Minikube emulates it) |

---

## 11. Exposing a Deployment with a Service

```powershell
kubectl expose deployment first-app --type=LoadBalancer --port=8080
```

```powershell
kubectl get services
```

On Minikube `EXTERNAL-IP` stays `<pending>`, so use:

```powershell
minikube service first-app
```

→ opens a URL to your app.

---

## 12. Restarting Containers

If the container crashes (e.g. app calls `process.exit()`), the Deployment **restarts it automatically**.

```powershell
kubectl get pods    # RESTARTS column increases; status may show CrashLoopBackOff
```

K8s uses an **increasing back-off delay** between restarts so a broken app doesn't loop endlessly fast.

---

## 13. Scaling in Action

```powershell
kubectl scale deployment/first-app --replicas=3
```

```powershell
kubectl get pods    # 3 pods; Service load-balances between them
```

If one Pod crashes, the others keep serving traffic. Scale back with `--replicas=1`.

---

## 14. Updating Deployments

New code → build/push **with a new tag** (K8s only re-pulls when the image name/tag changes):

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

`kub-first-app=` is the **container name** (from `kubectl describe deployment first-app`). Old Pods are replaced only once new ones are running (**rolling update**, no downtime).

---

## 15. Deployment Rollbacks & History

```powershell
kubectl rollout history deployment/first-app                # list revisions
kubectl rollout history deployment/first-app --revision=3   # details of one
kubectl rollout undo deployment/first-app                   # back to previous
kubectl rollout undo deployment/first-app --to-revision=1   # to specific one
```

Useful when a broken image (e.g. non-existent tag) leaves the rollout stuck.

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
| You tell K8s **each step** | You describe the **desired end state**, K8s figures out the steps |
| Like `docker run` | Like `docker-compose.yaml` |
| Hard to repeat / review | Config files in **Git** → repeatable, reviewable, shareable |

Real projects use **declarative**.

---

## 17. Creating a Deployment Configuration File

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

## 18. Adding Pod and Container Specs

The `template` describes the **Pods** the Deployment creates (always Pods, so no `kind` needed):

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

## 19. Working with Labels & Selectors

- **Labels** = key/value tags on objects (`app: second-app`, `tier: backend`). Any keys you like.
- **Selectors** = how one object finds others (Deployment → its Pods, Service → its Pods).
- A Deployment's `selector.matchLabels` **must match** the Pod template's labels — otherwise `apply` fails.

```yaml
selector:
  matchLabels:          # all labels must match
    app: second-app
    tier: backend
```

---

## 20. Creating a Service Declaratively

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

## 21. Updating & Deleting Resources

**Update:** edit the YAML (e.g. `replicas: 3` or new image tag) → run `kubectl apply -f deployment.yaml` again. K8s applies only the difference.

**Delete:**

```powershell
kubectl delete -f deployment.yaml -f service.yaml
```

(Or still `kubectl delete deployment second-app-deployment` – both work.)

---

## 22. Multiple vs Single Config Files

Combine objects in one file separated by `---`:

```yaml
apiVersion: v1
kind: Service
# ...
---
apiVersion: apps/v1
kind: Deployment
# ...
```

- Put the **Service first** – objects are created top to bottom, and a Service picks up matching Pods created later.
- Single file = one command; multiple files = smaller, easier to manage. Both are fine.

---

## 23. More on Labels & Selectors

`matchExpressions` = more powerful selection:

```yaml
selector:
  matchExpressions:
    - { key: app, operator: In, values: [second-app, first-app] }
    # operators: In, NotIn, Exists, DoesNotExist
```

Labels also work with `kubectl`:

```powershell
kubectl delete deployments,services -l group=example
```

Add `group: example` under `metadata.labels` of each object to use this.

---

## 24. Liveness Probes

By default K8s only knows if the **process** crashed. A **liveness probe** checks whether the app is actually **healthy**; if it fails, the container is restarted.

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

(Also: `readinessProbe` = should this Pod receive traffic yet?)

---

## 25. A Closer Look at the Configuration Options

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

Full reference: https://kubernetes.io/docs/reference/kubernetes-api/ — or `kubectl explain deployment.spec.template.spec.containers`.

---

## 26. Summary

- K8s needs a cluster you provide → locally **Minikube** + **kubectl**.
- **Objects**: Pod (runs containers) → managed by **Deployment** (desired state, scaling, updates, rollbacks) → exposed by **Service** (stable address + load balancing).
- **Imperative**: `kubectl create / expose / scale / set image / rollout undo`.
- **Declarative** (preferred): YAML + `kubectl apply -f`; **labels & selectors** link objects.
- K8s **self-heals** (restarts containers) and **liveness probes** catch "running but broken" apps.

### kubectl cheat sheet

| Command | Does |
| ------- | ---- |
| `kubectl get pods,deployments,services` | List objects |
| `kubectl describe pod <name>` | Details & events (debug!) |
| `kubectl logs <pod>` | Container logs |
| `kubectl apply -f file.yaml` | Create / update from file |
| `kubectl delete -f file.yaml` | Delete from file |
| `kubectl scale deployment/<n> --replicas=3` | Scale |
| `kubectl set image deployment/<n> <container>=<image:tag>` | Update image |
| `kubectl rollout status/history/undo deployment/<n>` | Rollouts |
| `minikube service <svc>` | Open a Service in browser |

---

## 27. Resources

- Objects overview: https://kubernetes.io/docs/concepts/overview/working-with-objects/
- Deployments: https://kubernetes.io/docs/concepts/workloads/controllers/deployment/
- Services: https://kubernetes.io/docs/concepts/services-networking/service/
- Labels & selectors: https://kubernetes.io/docs/concepts/overview/working-with-objects/labels/
- Probes: https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/
- Imperative vs declarative: https://kubernetes.io/docs/concepts/overview/working-with-objects/object-management/
