# Kubernetes Networking

**Contents**

1. [Introduction](#1-introduction)
2. [Starting Project & Our Goal](#2-starting-project--our-goal)
3. [Creating a First Deployment](#3-creating-a-first-deployment)
4. [Another Look at Services](#4-another-look-at-services)
5. [Multiple Containers in One Pod](#5-multiple-containers-in-one-pod)
6. [Pod-internal Communication](#6-pod-internal-communication)
7. [Creating Multiple Deployments](#7-creating-multiple-deployments)
8. [Pod-to-Pod Communication with IP Addresses & Environment Variables](#8-pod-to-pod-communication-with-ip-addresses--environment-variables)
9. [Using DNS for Pod-to-Pod Communication](#9-using-dns-for-pod-to-pod-communication)
10. [Which Approach Is Best? And a Challenge!](#10-which-approach-is-best-and-a-challenge)
11. [Important Hint: Create a tasks.txt File](#11-important-hint-create-a-taskstxt-file)
12. [Challenge Solution](#12-challenge-solution)
13. [Adding a Containerized Frontend](#13-adding-a-containerized-frontend)
14. [Deploying the Frontend with Kubernetes](#14-deploying-the-frontend-with-kubernetes)
15. [Using a Reverse Proxy for the Frontend](#15-using-a-reverse-proxy-for-the-frontend)
16. [Summary](#16-summary)
17. [Resources](#17-resources)

---

## 1. Introduction

How do containers talk **to each other** and **to the outside world** in Kubernetes?
- Inside one Pod, between Pods, and from the internet into the cluster.
- Tools: **Services**, **cluster-internal IPs**, auto-generated **env variables**, and **CoreDNS**.

**Why we study it:** almost every real app is several services (frontend, API, auth, DB). If they can't find each other reliably, nothing works.

---

## 2. Starting Project & Our Goal

Three backend APIs + a frontend:

```
               ┌──────────── Cluster ─────────────────────────┐
 Browser ──►   │ Frontend Pod ─► Users API ─► Auth API        │
 (internet)    │                 Tasks API ─► Auth API        │
               └──────────────────────────────────────────────┘
```

| Service | Reachable from |
| ------- | -------------- |
| **Users API** (signup/login) | Public |
| **Tasks API** (create/list tasks) | Public |
| **Auth API** (tokens, verify) | **Cluster-internal only** |

---

## 3. Creating a First Deployment

Start with **Users API** (auth dummy logic, no Auth API yet):

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: users-deployment
spec:
  replicas: 1
  selector:
    matchLabels: { app: users }
  template:
    metadata:
      labels: { app: users }
    spec:
      containers:
        - name: users
          image: <dockerhub-user>/kub-demo-users
```

---

## 4. Another Look at Services

Pods' IPs change → always reach Pods via a **Service**.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: users-service
spec:
  selector: { app: users }
  type: LoadBalancer        # public
  ports:
    - protocol: TCP
      port: 8080
      targetPort: 8080
```

| Type | Use |
| ---- | --- |
| `ClusterIP` | Internal only (default) – service-to-service |
| `NodePort` | Expose on each node's IP:port |
| `LoadBalancer` | Public, stable address via cloud LB |

```powershell
minikube service users-service
```

---

## 5. Multiple Containers in One Pod

Add **Auth API** as a second container in the **same Pod** as Users API (tightly coupled):

```yaml
    spec:
      containers:
        - name: users
          image: <dockerhub-user>/kub-demo-users:latest
          env:
            - name: AUTH_ADDRESS
              value: localhost
        - name: auth
          image: <dockerhub-user>/kub-demo-auth:latest
```

---

## 6. Pod-internal Communication

Containers in the **same Pod** share network namespace → talk via **`localhost:<port>`**.

```js
axios.get(`http://${process.env.AUTH_ADDRESS}/token/...`)  // AUTH_ADDRESS=localhost
```

Auth API is **not** exposed by the Service (only port 8080 of users), so it stays internal.

---

## 7. Creating Multiple Deployments

Better design: **Auth API in its own Deployment + Pod**, because Tasks API also needs it.
- Auth Service: `type: ClusterIP` → not reachable from outside.
- Users & Tasks in separate Deployments with their own `LoadBalancer` services.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: auth-service
spec:
  selector: { app: auth }
  type: ClusterIP
  ports:
    - protocol: TCP
      port: 80
      targetPort: 80
```

Now `localhost` no longer works between users ↔ auth — different Pods.

---

## 8. Pod-to-Pod Communication with IP Addresses & Environment Variables

**Option 1 – Service IP manually:** `kubectl get services` → copy auth-service `CLUSTER-IP` into `AUTH_ADDRESS`. Works, but brittle.

**Option 2 – Auto-generated env variables:** K8s injects env vars for every Service into Pods created **after** it:

```
<SERVICE_NAME>_SERVICE_HOST   e.g. AUTH_SERVICE_SERVICE_HOST
<SERVICE_NAME>_SERVICE_PORT
```

```js
axios.get(`http://${process.env.AUTH_SERVICE_SERVICE_HOST}/token/...`)
```

(Service name uppercased, `-` → `_`.) The Service must exist **before** the Pod.

---

## 9. Using DNS for Pod-to-Pod Communication

Every cluster runs **CoreDNS**. Each Service gets a DNS name:

```
<service-name>.<namespace>          e.g. auth-service.default
<service-name>.<namespace>.svc.cluster.local
```

```yaml
          env:
            - name: AUTH_ADDRESS
              value: 'auth-service.default'
```

Within the same namespace, just `auth-service` also works.

---

## 10. Which Approach Is Best? And a Challenge!

| Approach | When |
| -------- | ---- |
| `localhost` | Containers in the **same Pod** (tightly coupled, e.g. sidecar) |
| Service IP | ❌ Avoid – manual and changes if Service re-created |
| Env variables | OK, but order-dependent |
| **DNS (service name)** | ✅ Preferred – readable, stable |

**Challenge:** deploy the **Tasks API** yourself (Deployment + LoadBalancer Service, talking to Auth via DNS).

---

## 11. Important Hint: Create a tasks.txt File

The Tasks API stores tasks in a file. Create an empty `tasks.txt` in the tasks-api folder (or the folder from `TASKS_FOLDER`) before building the image, otherwise the API errors when reading it.

---

## 12. Challenge Solution

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: tasks-deployment
spec:
  replicas: 1
  selector:
    matchLabels: { app: tasks }
  template:
    metadata:
      labels: { app: tasks }
    spec:
      containers:
        - name: tasks
          image: <dockerhub-user>/kub-demo-tasks
          env:
            - name: AUTH_ADDRESS
              value: 'auth-service.default'
            - name: TASKS_FOLDER
              value: tasks
---
apiVersion: v1
kind: Service
metadata:
  name: tasks-service
spec:
  selector: { app: tasks }
  type: LoadBalancer
  ports:
    - protocol: TCP
      port: 8000
      targetPort: 8000
```

Test with Postman: requests need header `Authorization: Bearer abc`.

---

## 13. Adding a Containerized Frontend

- React frontend, built and served by **nginx** in a container (multi-stage Dockerfile).
- First test with plain Docker: `docker run -p 80:80 <user>/kub-demo-frontend`.
- Problem: browser calls Tasks API URL → **CORS** must be allowed in the API (`Access-Control-Allow-Origin` headers).

---

## 14. Deploying the Frontend with Kubernetes

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: frontend-deployment
spec:
  replicas: 1
  selector:
    matchLabels: { app: frontend }
  template:
    metadata:
      labels: { app: frontend }
    spec:
      containers:
        - name: frontend
          image: <dockerhub-user>/kub-demo-frontend
---
apiVersion: v1
kind: Service
metadata:
  name: frontend-service
spec:
  selector: { app: frontend }
  type: LoadBalancer
  ports:
    - protocol: TCP
      port: 80
      targetPort: 80
```

Issue: the frontend JS runs **in the browser** (outside the cluster), so a hard-coded Tasks API URL is needed – ugly.

---

## 15. Using a Reverse Proxy for the Frontend

Let nginx (inside the cluster) forward `/api` requests to the Tasks Service via cluster DNS:

```nginx
# nginx.conf
server {
  listen 80;

  location /api/ {
    proxy_pass http://tasks-service.default:8000/;
  }

  location / {
    root /usr/share/nginx/html;
    index index.html index.htm;
    try_files $uri $uri/ /index.html =404;
  }
}
```

Frontend code now calls relative `/api/tasks` – no hard-coded URLs, and the Tasks API could even become `ClusterIP`.

---

## 16. Summary

- **Same Pod** → `localhost`.
- **Pod to Pod** → via a **Service**: use DNS `service-name.namespace` (best) or auto env vars `X_SERVICE_HOST`.
- `ClusterIP` for internal services, `LoadBalancer` for public ones.
- Browser code runs outside the cluster → use a **reverse proxy** (nginx) in the frontend container to reach internal services.

```mermaid
flowchart LR
  B[Browser] --> FS[frontend-service<br/>LoadBalancer]
  FS --> FE[Frontend Pod<br/>nginx]
  FE -- /api --> TS[tasks-service]
  B --> US[users-service<br/>LoadBalancer]
  US --> U[Users Pod]
  TS --> T[Tasks Pod]
  U --> AS[auth-service<br/>ClusterIP]
  T --> AS
  AS --> A[Auth Pod]
```

---

## 17. Resources

- Services: https://kubernetes.io/docs/concepts/services-networking/service/
- DNS for Services & Pods: https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/
- Cluster networking: https://kubernetes.io/docs/concepts/cluster-administration/networking/
- Ingress (next level after LoadBalancer): https://kubernetes.io/docs/concepts/services-networking/ingress/
