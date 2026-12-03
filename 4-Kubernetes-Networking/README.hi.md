# Kubernetes Networking

**विषय-सूची**

1. [परिचय](#1-परिचय)
2. [शुरुआती प्रोजेक्ट और हमारा लक्ष्य](#2-शुरुआती-प्रोजेक्ट-और-हमारा-लक्ष्य)
3. [पहला Deployment बनाना](#3-पहला-deployment-बनाना)
4. [Services पर एक और नज़र](#4-services-पर-एक-और-नज़र)
5. [एक Pod में कई Containers](#5-एक-pod-में-कई-containers)
6. [Pod के अंदर का Communication](#6-pod-के-अंदर-का-communication)
7. [कई Deployments बनाना](#7-कई-deployments-बनाना)
8. [IP Addresses और Environment Variables से Pod-to-Pod Communication](#8-ip-addresses-और-environment-variables-से-pod-to-pod-communication)
9. [Pod-to-Pod Communication के लिए DNS का उपयोग](#9-pod-to-pod-communication-के-लिए-dns-का-उपयोग)
10. [कौन-सा तरीका सबसे अच्छा है? और एक Challenge!](#10-कौन-सा-तरीका-सबसे-अच्छा-है-और-एक-challenge)
11. [ज़रूरी Hint: tasks.txt फ़ाइल बनाएँ](#11-ज़रूरी-hint-taskstxt-फ़ाइल-बनाएँ)
12. [Challenge का Solution](#12-challenge-का-solution)
13. [Containerized Frontend जोड़ना](#13-containerized-frontend-जोड़ना)
14. [Kubernetes से Frontend को Deploy करना](#14-kubernetes-से-frontend-को-deploy-करना)
15. [Frontend के लिए Reverse Proxy का उपयोग](#15-frontend-के-लिए-reverse-proxy-का-उपयोग)
16. [सारांश](#16-सारांश)
17. [Resources](#17-resources)

---

## 1. परिचय

Kubernetes में containers **एक-दूसरे से** और **बाहरी दुनिया से** कैसे बात करते हैं?
- एक Pod के अंदर, Pods के बीच, और internet से cluster के अंदर।
- Tools: **Services**, **cluster-internal IPs**, auto-generated **env variables**, और **CoreDNS**।

**हम इसे क्यों पढ़ रहे हैं:** लगभग हर real app कई services से बनी होती है (frontend, API, auth, DB)। अगर ये एक-दूसरे को भरोसेमंद तरीके से ढूँढ न पाएँ, तो कुछ भी काम नहीं करेगा।

---

## 2. शुरुआती प्रोजेक्ट और हमारा लक्ष्य

तीन backend APIs + एक frontend:

```
               ┌──────────── Cluster ─────────────────────────┐
 Browser ──►   │ Frontend Pod ─► Users API ─► Auth API        │
 (internet)    │                 Tasks API ─► Auth API        │
               └──────────────────────────────────────────────┘
```

| Service | कहाँ से पहुँचा जा सकता है |
| ------- | -------------- |
| **Users API** (signup/login) | Public |
| **Tasks API** (tasks बनाना/list करना) | Public |
| **Auth API** (tokens, verify) | **सिर्फ़ cluster-internal** |

---

## 3. पहला Deployment बनाना

**Users API** से शुरू करते हैं (auth का dummy logic, अभी Auth API नहीं है):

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

## 4. Services पर एक और नज़र

Pods के IPs बदलते रहते हैं → Pods तक हमेशा **Service** के ज़रिए पहुँचें।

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
| `ClusterIP` | सिर्फ़ internal (default) – service-to-service |
| `NodePort` | हर node के IP:port पर expose करता है |
| `LoadBalancer` | Public, cloud LB के ज़रिए stable address |

```powershell
minikube service users-service
```

---

## 5. एक Pod में कई Containers

**Auth API** को Users API के **उसी Pod** में दूसरे container की तरह जोड़ते हैं (tightly coupled):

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

## 6. Pod के अंदर का Communication

**एक ही Pod** के containers network namespace share करते हैं → **`localhost:<port>`** से बात करते हैं।

```js
axios.get(`http://${process.env.AUTH_ADDRESS}/token/...`)  // AUTH_ADDRESS=localhost
```

Auth API को Service द्वारा expose **नहीं** किया गया है (सिर्फ़ users का port 8080 expose है), इसलिए यह internal ही रहती है।

---

## 7. कई Deployments बनाना

बेहतर design: **Auth API का अपना अलग Deployment + Pod**, क्योंकि Tasks API को भी इसकी ज़रूरत है।
- Auth Service: `type: ClusterIP` → बाहर से पहुँच नहीं।
- Users और Tasks अलग Deployments में, अपनी-अपनी `LoadBalancer` services के साथ।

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

अब users ↔ auth के बीच `localhost` काम नहीं करता — क्योंकि ये अलग Pods हैं।

---

## 8. IP Addresses और Environment Variables से Pod-to-Pod Communication

**Option 1 – Service IP हाथ से:** `kubectl get services` → auth-service का `CLUSTER-IP` copy करके `AUTH_ADDRESS` में डालें। काम करता है, लेकिन नाज़ुक (brittle) है।

**Option 2 – Auto-generated env variables:** K8s हर Service के लिए env vars inject करता है, उन Pods में जो Service के **बाद** बनते हैं:

```
<SERVICE_NAME>_SERVICE_HOST   e.g. AUTH_SERVICE_SERVICE_HOST
<SERVICE_NAME>_SERVICE_PORT
```

```js
axios.get(`http://${process.env.AUTH_SERVICE_SERVICE_HOST}/token/...`)
```

(Service का नाम uppercase, `-` → `_`।) Service का **Pod से पहले** मौजूद होना ज़रूरी है।

---

## 9. Pod-to-Pod Communication के लिए DNS का उपयोग

हर cluster में **CoreDNS** चलता है। हर Service को एक DNS name मिलता है:

```
<service-name>.<namespace>          e.g. auth-service.default
<service-name>.<namespace>.svc.cluster.local
```

```yaml
          env:
            - name: AUTH_ADDRESS
              value: 'auth-service.default'
```

उसी namespace के अंदर सिर्फ़ `auth-service` भी चल जाता है।

---

## 10. कौन-सा तरीका सबसे अच्छा है? और एक Challenge!

| तरीका | कब |
| -------- | ---- |
| `localhost` | **एक ही Pod** के containers (tightly coupled, जैसे sidecar) |
| Service IP | ❌ बचें – manual है और Service दोबारा बने तो बदल जाता है |
| Env variables | ठीक है, लेकिन order-dependent |
| **DNS (service name)** | ✅ Preferred – readable, stable |

**Challenge:** **Tasks API** खुद deploy करें (Deployment + LoadBalancer Service, Auth से DNS के ज़रिए बात करते हुए)।

---

## 11. ज़रूरी Hint: tasks.txt फ़ाइल बनाएँ

Tasks API tasks को एक file में store करती है। Image build करने से पहले tasks-api folder में (या `TASKS_FOLDER` वाले folder में) एक खाली `tasks.txt` बना लें, वरना file पढ़ते समय API error देगी।

---

## 12. Challenge का Solution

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

Postman से test करें: requests में header `Authorization: Bearer abc` चाहिए।

---

## 13. Containerized Frontend जोड़ना

- React frontend, जो container में **nginx** से build और serve होता है (multi-stage Dockerfile)।
- पहले plain Docker से test करें: `docker run -p 80:80 <user>/kub-demo-frontend`।
- Problem: browser Tasks API URL को call करता है → API में **CORS** allow करना होगा (`Access-Control-Allow-Origin` headers)।

---

## 14. Kubernetes से Frontend को Deploy करना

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

Issue: frontend का JS **browser में** चलता है (cluster के बाहर), इसलिए Tasks API का URL hard-code करना पड़ता है – यह बदसूरत है।

---

## 15. Frontend के लिए Reverse Proxy का उपयोग

nginx (cluster के अंदर) को `/api` requests cluster DNS के ज़रिए Tasks Service तक forward करने दें:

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

Frontend code अब relative `/api/tasks` call करता है – कोई hard-coded URL नहीं, और Tasks API को `ClusterIP` भी बनाया जा सकता है।

---

## 16. सारांश

- **Same Pod** → `localhost`।
- **Pod to Pod** → **Service** के ज़रिए: DNS `service-name.namespace` (सबसे अच्छा) या auto env vars `X_SERVICE_HOST`।
- Internal services के लिए `ClusterIP`, public के लिए `LoadBalancer`।
- Browser code cluster के बाहर चलता है → internal services तक पहुँचने के लिए frontend container में **reverse proxy** (nginx) का उपयोग करें।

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
- Ingress (LoadBalancer के बाद अगला level): https://kubernetes.io/docs/concepts/services-networking/ingress/
