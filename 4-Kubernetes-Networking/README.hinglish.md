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

Kubernetes mein containers **ek-dusre se** aur **bahar ki duniya se** kaise baat karte hain?
- Ek Pod ke andar, Pods ke beech, aur internet se cluster ke andar.
- Tools: **Services**, **cluster-internal IPs**, auto-generated **env variables**, aur **CoreDNS**.

**Hum ye kyun padh rahe hain:** lagbhag har real app kai services se bani hoti hai (frontend, API, auth, DB). Agar ye ek-dusre ko reliably dhoondh nahi paayein, to kuch bhi kaam nahi karega.

---

## 2. Starting Project & Our Goal

Teen backend APIs + ek frontend:

```
               ┌──────────── Cluster ─────────────────────────┐
 Browser ──►   │ Frontend Pod ─► Users API ─► Auth API        │
 (internet)    │                 Tasks API ─► Auth API        │
               └──────────────────────────────────────────────┘
```

| Service | Kahan se reachable hai |
| ------- | -------------- |
| **Users API** (signup/login) | Public |
| **Tasks API** (tasks create/list karna) | Public |
| **Auth API** (tokens, verify) | **Sirf cluster-internal** |

---

## 3. Creating a First Deployment

**Users API** se shuru karte hain (auth ka dummy logic, abhi Auth API nahi hai):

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

Pods ke IPs badalte rehte hain → Pods tak hamesha **Service** ke through pahuncho.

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
| `ClusterIP` | Sirf internal (default) – service-to-service |
| `NodePort` | Har node ke IP:port par expose karta hai |
| `LoadBalancer` | Public, cloud LB ke through stable address |

```powershell
minikube service users-service
```

---

## 5. Multiple Containers in One Pod

**Auth API** ko Users API ke **same Pod** mein doosre container ki tarah add karte hain (tightly coupled):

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

**Same Pod** ke containers network namespace share karte hain → **`localhost:<port>`** se baat karte hain.

```js
axios.get(`http://${process.env.AUTH_ADDRESS}/token/...`)  // AUTH_ADDRESS=localhost
```

Auth API Service dwara expose **nahi** hoti (sirf users ka port 8080 expose hai), isliye wo internal hi rehti hai.

---

## 7. Creating Multiple Deployments

Better design: **Auth API ka apna alag Deployment + Pod**, kyunki Tasks API ko bhi iski zaroorat hai.
- Auth Service: `type: ClusterIP` → bahar se reachable nahi.
- Users aur Tasks alag Deployments mein, apni-apni `LoadBalancer` services ke saath.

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

Ab users ↔ auth ke beech `localhost` kaam nahi karta — kyunki ye alag Pods hain.

---

## 8. Pod-to-Pod Communication with IP Addresses & Environment Variables

**Option 1 – Service IP manually:** `kubectl get services` → auth-service ka `CLUSTER-IP` copy karke `AUTH_ADDRESS` mein daalo. Kaam karta hai, lekin fragile (brittle) hai.

**Option 2 – Auto-generated env variables:** K8s har Service ke liye env vars inject karta hai, un Pods mein jo Service ke **baad** bante hain:

```
<SERVICE_NAME>_SERVICE_HOST   e.g. AUTH_SERVICE_SERVICE_HOST
<SERVICE_NAME>_SERVICE_PORT
```

```js
axios.get(`http://${process.env.AUTH_SERVICE_SERVICE_HOST}/token/...`)
```

(Service ka naam uppercase, `-` → `_`.) Service ka **Pod se pehle** exist karna zaroori hai.

---

## 9. Using DNS for Pod-to-Pod Communication

Har cluster mein **CoreDNS** chalta hai. Har Service ko ek DNS name milta hai:

```
<service-name>.<namespace>          e.g. auth-service.default
<service-name>.<namespace>.svc.cluster.local
```

```yaml
          env:
            - name: AUTH_ADDRESS
              value: 'auth-service.default'
```

Same namespace ke andar sirf `auth-service` bhi chal jaata hai.

---

## 10. Which Approach Is Best? And a Challenge!

| Approach | Kab |
| -------- | ---- |
| `localhost` | **Same Pod** ke containers (tightly coupled, jaise sidecar) |
| Service IP | ❌ Avoid karo – manual hai aur Service dobara bane to badal jaata hai |
| Env variables | Theek hai, lekin order-dependent |
| **DNS (service name)** | ✅ Preferred – readable, stable |

**Challenge:** **Tasks API** khud deploy karo (Deployment + LoadBalancer Service, Auth se DNS ke through baat karte hue).

---

## 11. Important Hint: Create a tasks.txt File

Tasks API tasks ko ek file mein store karti hai. Image build karne se pehle tasks-api folder mein (ya `TASKS_FOLDER` wale folder mein) ek khaali `tasks.txt` bana lo, warna file padhte time API error degi.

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

Postman se test karo: requests mein header `Authorization: Bearer abc` chahiye.

---

## 13. Adding a Containerized Frontend

- React frontend, jo container mein **nginx** se build aur serve hota hai (multi-stage Dockerfile).
- Pehle plain Docker se test karo: `docker run -p 80:80 <user>/kub-demo-frontend`.
- Problem: browser Tasks API URL ko call karta hai → API mein **CORS** allow karna padega (`Access-Control-Allow-Origin` headers).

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

Issue: frontend ka JS **browser mein** chalta hai (cluster ke bahar), isliye Tasks API ka URL hard-code karna padta hai – ye ugly hai.

---

## 15. Using a Reverse Proxy for the Frontend

nginx (cluster ke andar) ko `/api` requests cluster DNS ke through Tasks Service tak forward karne do:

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

Frontend code ab relative `/api/tasks` call karta hai – koi hard-coded URL nahi, aur Tasks API ko `ClusterIP` bhi banaya ja sakta hai.

---

## 16. Summary

- **Same Pod** → `localhost`.
- **Pod to Pod** → **Service** ke through: DNS `service-name.namespace` (best) ya auto env vars `X_SERVICE_HOST`.
- Internal services ke liye `ClusterIP`, public ke liye `LoadBalancer`.
- Browser code cluster ke bahar chalta hai → internal services tak pahunchne ke liye frontend container mein **reverse proxy** (nginx) use karo.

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
- Ingress (LoadBalancer ke baad next level): https://kubernetes.io/docs/concepts/services-networking/ingress/
