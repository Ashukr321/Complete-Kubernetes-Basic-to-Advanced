# Real-World Project: From Code to Kubernetes on AWS

Ek real team containerized app aise ship karti hai: developer code likhta hai, **GitHub** pe push karta hai, **GitHub Actions** usko test karta hai, **Docker image** build karta hai, **Amazon ECR** pe publish karta hai, aur **Amazon EKS** cluster pe deploy karta hai jahan **Kubernetes** usko run karta hai, heal karta hai aur scale karta hai. Neeche ki har file complete hai. Inhe ek naye repo mein copy kar do aur aapke paas working pipeline ready hai.

![End-to-end flow: developer → GitHub → GitHub Actions → ECR → EKS → users (developer se users tak poora flow)](devops-flow.svg)

**Contents**

1. [Hum kya bana rahe hain](#1-hum-kya-bana-rahe-hain)
2. [Tools aur kaun kya karta hai](#2-tools-aur-kaun-kya-karta-hai)
3. [Developer code likhta hai](#3-developer-code-likhta-hai)
4. [App ko Dockerize karo](#4-app-ko-dockerize-karo)
5. [GitHub pe push karo](#5-github-pe-push-karo)
6. [One-time AWS setup](#6-one-time-aws-setup)
7. [Kubernetes manifests](#7-kubernetes-manifests)
8. [CI/CD pipeline (GitHub Actions)](#8-cicd-pipeline-github-actions)
9. [Cluster ke andar kya hota hai](#9-cluster-ke-andar-kya-hota-hai)
10. [Operate karo: logs, scaling, rollback](#10-operate-karo-logs-scaling-rollback)
11. [Production checklist](#11-production-checklist)
12. [Cleanup (AWS ka bill bachao)](#12-cleanup-aws-ka-bill-bachao)
13. [Interview angle: "Explain your CI/CD pipeline"](#13-interview-angle-explain-your-cicd-pipeline)

---

## 1. Hum kya bana rahe hain

Ek chhota sa **Task API** (Node.js) jisme `GET /api/tasks`, `POST /api/tasks` aur ek `/healthz` endpoint hai, aur ise bilkul production service ki tarah deploy karte hain:

```
Developer ──git push──► GitHub ──triggers──► GitHub Actions
                                              │ 1. test
                                              │ 2. docker build
                                              │ 3. push image ──► Amazon ECR
                                              │ 4. kubectl apply ──► Amazon EKS
                                                                      │ pulls image from ECR
Users ──► Route 53 ──► ALB (Ingress) ──► Service ──► Pods (3 replicas, autoscaled)
```

Repo layout:

```text
task-api/
├── src/server.js
├── test/server.test.js
├── package.json
├── Dockerfile
├── .dockerignore
├── k8s/
│   ├── 00-namespace.yaml
│   ├── configmap.yaml
│   ├── deployment.yaml
│   ├── service.yaml
│   ├── ingress.yaml
│   └── hpa.yaml
└── .github/workflows/ci-cd.yaml
```

---

## 2. Tools aur kaun kya karta hai

| Stage | Tool | Kaam |
| ----- | ---- | --- |
| Code | VS Code + Git | Developer code likhta hai, branch pe commit karta hai |
| Source control | **GitHub** | Pull request, code review, protected `main` branch |
| CI/CD | **GitHub Actions** | `main` mein har merge pe: Test → image build → push → deploy |
| Packaging | **Docker** | App ko ek immutable image mein badal deta hai |
| Registry | **Amazon ECR** | Private image registry jisse cluster image pull karta hai |
| Auth | **IAM + OIDC** | GitHub ko short-lived AWS credentials milte hain, koi access key store nahi hoti |
| Runtime | **Amazon EKS** (Kubernetes) | Pods run karta hai, restart karta hai, scale karta hai, naye versions rollout karta hai |
| Traffic | **AWS Load Balancer Controller → ALB**, Route 53 | Internet → Ingress → Service → Pods |
| Observe | `kubectl`, CloudWatch Container Insights | Logs, metrics, alerts |

---

## 3. Developer code likhta hai

`package.json`

```json
{
  "name": "task-api",
  "version": "1.0.0",
  "main": "src/server.js",
  "scripts": {
    "start": "node src/server.js",
    "test": "node --test"
  },
  "dependencies": {
    "express": "^4.21.2"
  }
}
```

`src/server.js`

```js
const express = require("express");

const app = express();
app.use(express.json());

const tasks = [];
const VERSION = process.env.APP_VERSION || "dev";

// liveness/readiness probes hit this
app.get("/healthz", (_req, res) => res.json({ status: "ok", version: VERSION }));

app.get("/api/tasks", (_req, res) => res.json(tasks));

app.post("/api/tasks", (req, res) => {
  if (!req.body?.title) return res.status(400).json({ error: "title is required" });
  const task = { id: tasks.length + 1, title: String(req.body.title) };
  tasks.push(task);
  res.status(201).json(task);
});

if (require.main === module) {
  const port = process.env.PORT || 3000;
  const server = app.listen(port, () => console.log(`task-api ${VERSION} on :${port}`));
  // Kubernetes sends SIGTERM before killing a Pod: finish in-flight requests first
  process.on("SIGTERM", () => server.close(() => process.exit(0)));
}

module.exports = app;
```

`test/server.test.js`

```js
const test = require("node:test");
const assert = require("node:assert");
const app = require("../src/server");

test("health endpoint responds", async () => {
  const server = app.listen(0);
  const { port } = server.address();
  const res = await fetch(`http://localhost:${port}/healthz`);
  assert.strictEqual(res.status, 200);
  server.close();
});
```

Locally run karo:

```bash
npm install
npm test
npm start          # http://localhost:3000/api/tasks
```

> In-memory `tasks` sirf demo ke liye hai. Real service data ko database (RDS, DynamoDB) mein store karti hai, kyunki Pods kisi bhi time replace aur scale ho sakte hain.

---

## 4. App ko Dockerize karo

`Dockerfile`

```dockerfile
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
```

`.dockerignore`

```text
node_modules
.git
test
k8s
.github
```

Ise waise hi build aur run karo jaise Kubernetes karega:

```bash
docker build -t task-api:local .
docker run --rm -p 3000:3000 task-api:local
curl localhost:3000/healthz
```

Ye choices kyun:
- **Small base image** (`alpine`) → har node pe faster pull, kam CVEs.
- **`npm ci --omit=dev`** → lock file ke exact versions, production mein test tools nahi.
- **`USER node`** → container root ke roop mein run nahi hota.
- **Image mein koi secrets nahi** → config runtime pe Kubernetes se aata hai.

---

## 5. GitHub pe push karo

```bash
git init
git add .
git commit -m "feat: task api"
git branch -M main
git remote add origin https://github.com/<you>/task-api.git
git push -u origin main
```

Daily team workflow:

1. `git checkout -b feature/add-delete-endpoint`
2. Branch ko commit aur push karo, phir ek **Pull Request** open karo.
3. GitHub Actions PR pe **tests** run karta hai. Reviewer approve karta hai.
4. `main` mein merge karo. Isse **build + deploy** trigger hota hai.

`main` ko protect karo (Settings → Branches): PR, ek review aur green checks zaroori karo. Production mein koi seedha push nahi karta.

---

## 6. One-time AWS setup

Ye platform/DevOps engineer ek baar karta hai. Region `ap-south-1` (Mumbai) use kiya hai; apna region laga lo.

**1. ECR repository (jahan images rehti hain)**

```bash
aws ecr create-repository --repository-name task-api --image-scanning-configuration scanOnPush=true --region ap-south-1
```

**2. `eksctl` se EKS cluster**

`cluster.yaml`

```yaml
apiVersion: eksctl.io/v1alpha5
kind: ClusterConfig
metadata:
  name: demo-cluster
  region: ap-south-1
iam:
  withOIDC: true                # lets Pods/controllers get IAM roles
managedNodeGroups:
  - name: workers
    instanceType: t3.medium
    desiredCapacity: 2
    minSize: 2
    maxSize: 4
    privateNetworking: true     # nodes in private subnets, only the ALB is public
addons:
  - name: vpc-cni
  - name: coredns
  - name: kube-proxy
  - name: metrics-server        # needed by the HorizontalPodAutoscaler
```

```bash
eksctl create cluster -f cluster.yaml      # ~15 min: VPC, control plane, nodes
kubectl get nodes
```

Managed node groups ko `AmazonEC2ContainerRegistryReadOnly` policy milti hai, isliye nodes bina extra setup ke **ECR se pull** kar sakte hain.

**3. AWS Load Balancer Controller** (ye `Ingress` ko ALB mein badalta hai). Ise Helm se install karo, official guide follow karke: https://docs.aws.amazon.com/eks/latest/userguide/lbc-helm.html

**4. GitHub Actions ko bina access keys ke AWS mein aane do (OIDC)**

- IAM → Identity providers → `token.actions.githubusercontent.com` add karo (audience `sts.amazonaws.com`).
- Ek role `github-deploy-task-api` banao jiski trust policy sirf aapke repo ko allow kare:

```json
{
  "Effect": "Allow",
  "Principal": { "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com" },
  "Action": "sts:AssumeRoleWithWebIdentity",
  "Condition": {
    "StringEquals": { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com" },
    "StringLike": { "token.actions.githubusercontent.com:sub": "repo:<you>/task-api:*" }
  }
}
```

- Permissions: `task-api` ECR repo mein push aur `eks:DescribeCluster`.
- Role ko Kubernetes ke **andar** bhi access do, EKS access entry se, sirf ek namespace tak limited:

```bash
aws eks create-access-entry --cluster-name demo-cluster \
  --principal-arn arn:aws:iam::<ACCOUNT_ID>:role/github-deploy-task-api
aws eks associate-access-policy --cluster-name demo-cluster \
  --principal-arn arn:aws:iam::<ACCOUNT_ID>:role/github-deploy-task-api \
  --policy-arn arn:aws:eks::aws:cluster-access-policy/AmazonEKSEditPolicy \
  --access-scope type=namespace,namespaces=task-api
```

- Role ARN ko GitHub secret `AWS_DEPLOY_ROLE_ARN` ke naam se save karo.

> Namespace ek baar haath se banao (`kubectl apply -f k8s/00-namespace.yaml`): deploy role usi namespace tak scoped hai aur use create nahi kar sakta.

---

## 7. Kubernetes manifests

`k8s/00-namespace.yaml` (`00-` prefix ki wajah se `kubectl apply -f k8s/` ise sabse pehle create karta hai)

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: task-api
```

`k8s/configmap.yaml`

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: task-api-config
  namespace: task-api
data:
  PORT: "3000"
  LOG_LEVEL: info
```

`k8s/deployment.yaml` (`IMAGE_PLACEHOLDER` ko pipeline us commit se bani exact image se replace kar deti hai)

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: task-api
  namespace: task-api
  labels: { app: task-api }
spec:
  replicas: 3
  revisionHistoryLimit: 5
  strategy:
    type: RollingUpdate
    rollingUpdate: { maxSurge: 1, maxUnavailable: 0 }   # zero-downtime deploys
  selector:
    matchLabels: { app: task-api }
  template:
    metadata:
      labels: { app: task-api }
    spec:
      containers:
        - name: task-api
          image: IMAGE_PLACEHOLDER
          ports:
            - containerPort: 3000
          envFrom:
            - configMapRef: { name: task-api-config }
          resources:
            requests: { cpu: 100m, memory: 128Mi }
            limits: { memory: 256Mi }
          readinessProbe:            # only send traffic when ready
            httpGet: { path: /healthz, port: 3000 }
            periodSeconds: 5
          livenessProbe:             # restart if it hangs
            httpGet: { path: /healthz, port: 3000 }
            initialDelaySeconds: 10
            periodSeconds: 10
          securityContext:
            runAsNonRoot: true
            allowPrivilegeEscalation: false
```

`k8s/service.yaml`

```yaml
apiVersion: v1
kind: Service
metadata:
  name: task-api
  namespace: task-api
spec:
  type: ClusterIP              # internal; the ALB reaches it through the Ingress
  selector: { app: task-api }
  ports:
    - port: 80
      targetPort: 3000
```

`k8s/ingress.yaml`

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: task-api
  namespace: task-api
  annotations:
    alb.ingress.kubernetes.io/scheme: internet-facing
    alb.ingress.kubernetes.io/target-type: ip
    alb.ingress.kubernetes.io/healthcheck-path: /healthz
spec:
  ingressClassName: alb
  rules:
    - http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service: { name: task-api, port: { number: 80 } }
```

`k8s/hpa.yaml`

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: task-api
  namespace: task-api
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: task-api }
  minReplicas: 3
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target: { type: Utilization, averageUtilization: 70 }
```

---

## 8. CI/CD pipeline (GitHub Actions)

`.github/workflows/ci-cd.yaml`

```yaml
name: ci-cd

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read
  id-token: write          # lets the job request an OIDC token for AWS

env:
  AWS_REGION: ap-south-1
  ECR_REPOSITORY: task-api
  EKS_CLUSTER: demo-cluster

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm }
      - run: npm ci
      - run: npm test

  build-and-push:
    needs: test
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    outputs:
      tag: ${{ steps.vars.outputs.tag }}
    steps:
      - uses: actions/checkout@v4
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: ${{ secrets.AWS_DEPLOY_ROLE_ARN }}
          aws-region: ${{ env.AWS_REGION }}
      - id: ecr
        uses: aws-actions/amazon-ecr-login@v2
      - id: vars
        run: echo "tag=${GITHUB_SHA::7}" >> "$GITHUB_OUTPUT"
      - uses: docker/build-push-action@v6
        with:
          context: .
          push: true
          tags: ${{ steps.ecr.outputs.registry }}/${{ env.ECR_REPOSITORY }}:${{ steps.vars.outputs.tag }}

  deploy:
    needs: build-and-push
    runs-on: ubuntu-latest
    environment: production    # optional manual approval in GitHub settings
    steps:
      - uses: actions/checkout@v4
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: ${{ secrets.AWS_DEPLOY_ROLE_ARN }}
          aws-region: ${{ env.AWS_REGION }}
      - id: ecr
        uses: aws-actions/amazon-ecr-login@v2
      - name: Deploy to EKS
        run: |
          IMAGE="${{ steps.ecr.outputs.registry }}/${ECR_REPOSITORY}:${{ needs.build-and-push.outputs.tag }}"
          aws eks update-kubeconfig --name "$EKS_CLUSTER" --region "$AWS_REGION"
          sed -i "s|IMAGE_PLACEHOLDER|$IMAGE|" k8s/deployment.yaml
          kubectl apply -f k8s/
          kubectl -n task-api rollout status deployment/task-api --timeout=180s
```

Har job kya prove karta hai:

| Job | Kab chalta hai | Kab fail hota hai |
| --- | ------- | ---------- |
| `test` | har PR aur push pe | koi unit test toot jaye, to PR merge nahi ho sakta |
| `build-and-push` | sirf `main` pe | image build nahi hoti ya push nahi ho paati |
| `deploy` | image ban jaane ke baad | naye Pods 180s mein **Ready** nahi hote, to pipeline red ho jati hai aur purane Pods serve karte rehte hain |

**Images ko hamesha git commit SHA se tag karo, sirf `latest` se kabhi nahi.** Phir har running Pod ko ek exact commit tak trace kiya ja sakta hai, aur rollback ka matlab bas "pichla tag deploy karo".

> **GitOps alternative:** CI se `kubectl apply` karne ke bajaye, pipeline naya image tag ek config repo mein commit karti hai aur **Argo CD** (cluster ke andar chalta hai) use sync kar deta hai. CI ko kabhi cluster credentials ki zaroorat nahi padti, aur Git hi single source of truth hota hai. Zyadatar bade teams yahin pahunchte hain.

---

## 9. Cluster ke andar kya hota hai

Jab deploy job `kubectl apply` chalata hai:

1. **kube-apiserver** GitHub role ko authenticate karta hai (EKS access entry) aur naya Deployment spec **etcd** mein store karta hai.
2. **Deployment controller** ko naya Pod template dikhta hai aur wo ek naya **ReplicaSet** banata hai.
3. **Scheduler** har naye Pod ke liye ek worker node chunta hai (`requests` ke hisaab se enough CPU/memory wala).
4. Us node ka **kubelet** **containerd** se kehta hai ki **ECR se image pull** kare aur container start kare.
5. **Readiness probe** pass hota hai, to Pod Service endpoints aur ALB target group mein add ho jata hai.
6. Tabhi ek purana Pod hataya jata hai (`maxUnavailable: 0`), aur ye tab tak repeat hota hai jab tak saare 3 Pods naye version pe na chalne lagein.

Jab user API call karta hai:

```
User ─► Route 53 (api.example.com) ─► ALB (created from the Ingress)
     ─► Pod IP directly (target-type: ip) ─► container :3000
```

Self-healing aur scaling, bina kisi ke kuch kiye:
- Container crash hua → kubelet use **restart** karta hai.
- Node mar gaya → uske Pods healthy nodes pe **reschedule** ho jate hain.
- CPU 70% se upar → **HPA** Pods add karta hai (10 tak). Agar nodes full hain, to Cluster Autoscaler ya Karpenter nodes add karta hai.

---

## 10. Operate karo: logs, scaling, rollback

```bash
kubectl -n task-api get pods,svc,ingress,hpa
kubectl -n task-api logs deploy/task-api -f
kubectl -n task-api describe pod <pod-name>        # events: image pull errors, probe failures
kubectl -n task-api rollout history deployment/task-api
kubectl -n task-api rollout undo deployment/task-api   # instant rollback
kubectl -n task-api get ingress task-api -o jsonpath='{.status.loadBalancer.ingress[0].hostname}'
```

Common failures aur kahan dekhna hai:

| Symptom | Likely cause | Fix |
| ------- | ------------ | --- |
| `ImagePullBackOff` | galat tag, ya node role ECR read nahi kar sakta | image URI aur node IAM policy check karo |
| `CrashLoopBackOff` | app start pe hi crash ho rahi hai (env/config missing) | `kubectl logs --previous` |
| Pods `Running` hain par `0/1 READY` | readiness probe fail ho raha hai | `/healthz` aur port check karo |
| Ingress ko address nahi mila | Load Balancer Controller missing hai, ya subnets tagged nahi hain | controller logs, subnet tags `kubernetes.io/role/elb` |
| Pipeline `rollout status` pe atka hai | naye Pods kabhi Ready nahi hote | `kubectl describe pod`, phir rollback karo |

---

## 11. Production checklist

- [ ] Images commit SHA se tagged aur scanned (ECR scan on push / CI mein Trivy)
- [ ] GitHub mein koi long-lived AWS keys nahi: sirf **OIDC role**
- [ ] Har container pe `requests`/`limits`, readiness aur liveness probes
- [ ] `replicas ≥ 2`, AZs mein spread, node upgrades ke liye PodDisruptionBudget
- [ ] Secrets **AWS Secrets Manager** mein (External Secrets Operator), Git mein nahi
- [ ] ALB pe ACM certificate ke saath HTTPS, aur Route 53 record
- [ ] Logs aur metrics CloudWatch Container Insights ya Prometheus + Grafana mein, plus alerts
- [ ] Alag `dev` / `staging` / `prod` (namespaces ya clusters), same pipeline se promote hote hain
- [ ] GitHub mein `production` environment pe manual approval

---

## 12. Cleanup (AWS ka bill bachao)

```bash
kubectl delete -f k8s/                 # deletes the ALB created by the Ingress
eksctl delete cluster -f cluster.yaml  # control plane, nodes, VPC
aws ecr delete-repository --repository-name task-api --force --region ap-south-1
```

EKS ka control plane lagbhag $0.10/hour padta hai, upar se EC2 nodes aur ALB ka cost, isliye practice ke baad delete kar do.

---

## 13. Interview angle: "Explain your CI/CD pipeline"

Ek strong answer diagram wale hi path pe chalta hai:

> "Developers feature branches pe kaam karte hain aur pull requests open karte hain. GitHub Actions har PR pe unit tests run karta hai, aur `main` protected hai. Merge hone pe pipeline Docker image build karti hai, usko commit SHA se tag karti hai, scan karti hai aur ECR pe push karti hai. AWS access OIDC se hota hai, isliye koi keys store nahi hoti. Deploy job hamare Kubernetes manifests mein image update karta hai aur unhe EKS pe apply karta hai. Deployment readiness probes aur `maxUnavailable: 0` ke saath rolling update karta hai, isliye koi downtime nahi hota, aur job `rollout status` pe wait karta hai, to bad release pipeline fail kar deti hai jabki purane Pods serve karte rehte hain. Traffic Route 53 aur AWS Load Balancer Controller se managed ALB ke through aata hai. HPA CPU ke basis pe Pods scale karta hai, aur Karpenter nodes add karta hai. Rollback ke liye hum `kubectl rollout undo` chalate hain ya pichla SHA redeploy karte hain. Hum deploys ko Argo CD pe shift kar rahe hain taaki Git source of truth rahe."

Follow-ups jinki taiyari karni chahiye: *Secrets kaise handle karte ho? Blue/green ya canary kaise karoge (Argo Rollouts)? dev → prod kaise promote karte ho? Agar DB migration fail ho jaye to?*
