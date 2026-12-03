# Real-World Project: From Code to Kubernetes on AWS

This is how a real team ships a containerized app: a developer writes code, pushes to **GitHub**, **GitHub Actions** tests it, builds a **Docker image**, publishes it to **Amazon ECR**, and deploys it to an **Amazon EKS** cluster where **Kubernetes** runs, heals and scales it. Every file below is complete. Copy them into a new repo and you have a working pipeline.

![End-to-end flow: developer → GitHub → GitHub Actions → ECR → EKS → users](devops-flow.svg)

**Contents**

1. [What we build](#1-what-we-build)
2. [Tools and who does what](#2-tools-and-who-does-what)
3. [Developer writes the code](#3-developer-writes-the-code)
4. [Dockerize the app](#4-dockerize-the-app)
5. [Push to GitHub](#5-push-to-github)
6. [One-time AWS setup](#6-one-time-aws-setup)
7. [Kubernetes manifests](#7-kubernetes-manifests)
8. [The CI/CD pipeline (GitHub Actions)](#8-the-cicd-pipeline-github-actions)
9. [What happens inside the cluster](#9-what-happens-inside-the-cluster)
10. [Operate it: logs, scaling, rollback](#10-operate-it-logs-scaling-rollback)
11. [Production checklist](#11-production-checklist)
12. [Cleanup (avoid the AWS bill)](#12-cleanup-avoid-the-aws-bill)
13. [Interview angle: "Explain your CI/CD pipeline"](#13-interview-angle-explain-your-cicd-pipeline)

---

## 1. What we build

A small **Task API** (Node.js) with `GET /api/tasks`, `POST /api/tasks` and a `/healthz` endpoint, deployed like a production service:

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

## 2. Tools and who does what

| Stage | Tool | Job |
| ----- | ---- | --- |
| Code | VS Code + Git | Developer writes code, commits on a branch |
| Source control | **GitHub** | Pull request, code review, protected `main` branch |
| CI/CD | **GitHub Actions** | Test → build image → push → deploy, on every merge to `main` |
| Packaging | **Docker** | Turns the app into an immutable image |
| Registry | **Amazon ECR** | Private image registry the cluster pulls from |
| Auth | **IAM + OIDC** | GitHub gets short-lived AWS credentials, no access keys stored |
| Runtime | **Amazon EKS** (Kubernetes) | Runs Pods, restarts them, scales them, rolls out new versions |
| Traffic | **AWS Load Balancer Controller → ALB**, Route 53 | Internet → Ingress → Service → Pods |
| Observe | `kubectl`, CloudWatch Container Insights | Logs, metrics, alerts |

---

## 3. Developer writes the code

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

Run locally:

```bash
npm install
npm test
npm start          # http://localhost:3000/api/tasks
```

> In-memory `tasks` is only for the demo. A real service stores data in a database (RDS, DynamoDB) because Pods are replaced and scaled at any time.

---

## 4. Dockerize the app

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

Build and run it like Kubernetes will:

```bash
docker build -t task-api:local .
docker run --rm -p 3000:3000 task-api:local
curl localhost:3000/healthz
```

Why these choices:
- **Small base image** (`alpine`) → faster pulls on every node, fewer CVEs.
- **`npm ci --omit=dev`** → exact versions from the lock file, no test tools in production.
- **`USER node`** → container doesn't run as root.
- **No secrets in the image** → config comes from Kubernetes at runtime.

---

## 5. Push to GitHub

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
2. Commit and push the branch, then open a **Pull Request**.
3. GitHub Actions runs **tests** on the PR. A reviewer approves.
4. Merge to `main`. This triggers **build + deploy**.

Protect `main` (Settings → Branches): require a PR, a review and green checks. Nobody pushes straight to production.

---

## 6. One-time AWS setup

Done once by the platform/DevOps engineer. Region used: `ap-south-1` (Mumbai); change it to yours.

**1. ECR repository (where images live)**

```bash
aws ecr create-repository --repository-name task-api --image-scanning-configuration scanOnPush=true --region ap-south-1
```

**2. EKS cluster with `eksctl`**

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

Managed node groups get the `AmazonEC2ContainerRegistryReadOnly` policy, so nodes can **pull from ECR** without extra setup.

**3. AWS Load Balancer Controller** (turns an `Ingress` into an ALB). Install it with Helm by following the official guide: https://docs.aws.amazon.com/eks/latest/userguide/lbc-helm.html

**4. Let GitHub Actions into AWS without access keys (OIDC)**

- IAM → Identity providers → add `token.actions.githubusercontent.com` (audience `sts.amazonaws.com`).
- Create a role `github-deploy-task-api` whose trust policy only allows your repo:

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

- Permissions: push to the `task-api` ECR repo and `eks:DescribeCluster`.
- Give the role access **inside** Kubernetes with an EKS access entry, limited to one namespace:

```bash
aws eks create-access-entry --cluster-name demo-cluster \
  --principal-arn arn:aws:iam::<ACCOUNT_ID>:role/github-deploy-task-api
aws eks associate-access-policy --cluster-name demo-cluster \
  --principal-arn arn:aws:iam::<ACCOUNT_ID>:role/github-deploy-task-api \
  --policy-arn arn:aws:eks::aws:cluster-access-policy/AmazonEKSEditPolicy \
  --access-scope type=namespace,namespaces=task-api
```

- Save the role ARN as the GitHub secret `AWS_DEPLOY_ROLE_ARN`.

> Create the namespace once by hand (`kubectl apply -f k8s/00-namespace.yaml`): the deploy role is scoped to that namespace and can't create it.

---

## 7. Kubernetes manifests

`k8s/00-namespace.yaml` (the `00-` prefix makes `kubectl apply -f k8s/` create it first)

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

`k8s/deployment.yaml` (`IMAGE_PLACEHOLDER` is replaced by the pipeline with the exact image built from the commit)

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

## 8. The CI/CD pipeline (GitHub Actions)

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

What each job proves:

| Job | Runs on | Fails when |
| --- | ------- | ---------- |
| `test` | every PR and push | a unit test breaks, so the PR can't merge |
| `build-and-push` | `main` only | the image doesn't build or can't be pushed |
| `deploy` | after the image exists | new Pods don't become **Ready** in 180s, so the pipeline goes red and the old Pods keep serving |

**Tag images with the git commit SHA, never only `latest`.** Every running Pod can then be traced back to an exact commit, and a rollback is just "deploy the previous tag".

> **GitOps alternative:** instead of `kubectl apply` from CI, the pipeline commits the new image tag to a config repo and **Argo CD** (running inside the cluster) syncs it. CI never needs cluster credentials, and Git is the single source of truth. Most large teams end up here.

---

## 9. What happens inside the cluster

When the deploy job runs `kubectl apply`:

1. **kube-apiserver** authenticates the GitHub role (EKS access entry) and stores the new Deployment spec in **etcd**.
2. The **Deployment controller** sees a new Pod template and creates a new **ReplicaSet**.
3. The **scheduler** picks a worker node for each new Pod (enough CPU/memory from `requests`).
4. The **kubelet** on that node asks **containerd** to **pull the image from ECR** and starts the container.
5. The **readiness probe** passes, so the Pod is added to the Service endpoints and the ALB target group.
6. Only then is one old Pod removed (`maxUnavailable: 0`), and this repeats until all 3 Pods run the new version.

When a user calls the API:

```
User ─► Route 53 (api.example.com) ─► ALB (created from the Ingress)
     ─► Pod IP directly (target-type: ip) ─► container :3000
```

Self-healing and scaling without anyone doing anything:
- A container crashes → kubelet **restarts** it.
- A node dies → its Pods are **rescheduled** on healthy nodes.
- CPU above 70% → the **HPA** adds Pods (up to 10). If the nodes are full, Cluster Autoscaler or Karpenter adds nodes.

---

## 10. Operate it: logs, scaling, rollback

```bash
kubectl -n task-api get pods,svc,ingress,hpa
kubectl -n task-api logs deploy/task-api -f
kubectl -n task-api describe pod <pod-name>        # events: image pull errors, probe failures
kubectl -n task-api rollout history deployment/task-api
kubectl -n task-api rollout undo deployment/task-api   # instant rollback
kubectl -n task-api get ingress task-api -o jsonpath='{.status.loadBalancer.ingress[0].hostname}'
```

Common failures and where to look:

| Symptom | Likely cause | Fix |
| ------- | ------------ | --- |
| `ImagePullBackOff` | wrong tag, or the node role can't read ECR | check the image URI and the node IAM policy |
| `CrashLoopBackOff` | app crashes on start (missing env/config) | `kubectl logs --previous` |
| Pods `Running` but `0/1 READY` | readiness probe failing | check `/healthz` and the port |
| Ingress has no address | Load Balancer Controller missing, or subnets not tagged | controller logs, subnet tags `kubernetes.io/role/elb` |
| Pipeline stuck on `rollout status` | new Pods never become Ready | `kubectl describe pod`, then roll back |

---

## 11. Production checklist

- [ ] Images tagged with the commit SHA and scanned (ECR scan on push / Trivy in CI)
- [ ] No long-lived AWS keys in GitHub: **OIDC role** only
- [ ] `requests`/`limits`, readiness and liveness probes on every container
- [ ] `replicas ≥ 2`, spread across AZs, PodDisruptionBudget for node upgrades
- [ ] Secrets in **AWS Secrets Manager** (External Secrets Operator), not in Git
- [ ] HTTPS on the ALB with an ACM certificate, and a Route 53 record
- [ ] Logs and metrics in CloudWatch Container Insights or Prometheus + Grafana, plus alerts
- [ ] Separate `dev` / `staging` / `prod` (namespaces or clusters), promoted through the same pipeline
- [ ] Manual approval on the `production` environment in GitHub

---

## 12. Cleanup (avoid the AWS bill)

```bash
kubectl delete -f k8s/                 # deletes the ALB created by the Ingress
eksctl delete cluster -f cluster.yaml  # control plane, nodes, VPC
aws ecr delete-repository --repository-name task-api --force --region ap-south-1
```

EKS costs about $0.10/hour for the control plane plus EC2 nodes and the ALB, so delete it after practice.

---

## 13. Interview angle: "Explain your CI/CD pipeline"

A strong answer walks the same path as the diagram:

> "Developers work on feature branches and open pull requests. GitHub Actions runs unit tests on every PR, and `main` is protected. On merge, the pipeline builds a Docker image, tags it with the commit SHA, scans it and pushes it to ECR. AWS access uses OIDC, so there are no stored keys. The deploy job updates the image in our Kubernetes manifests and applies them to EKS. The Deployment does a rolling update with readiness probes and `maxUnavailable: 0`, so there's no downtime, and the job waits on `rollout status`, so a bad release fails the pipeline while old Pods keep serving. Traffic comes through Route 53 and an ALB managed by the AWS Load Balancer Controller. The HPA scales Pods on CPU, and Karpenter adds nodes. For rollback we run `kubectl rollout undo` or redeploy the previous SHA. We're moving deploys to Argo CD so Git is the source of truth."

Follow-ups to prepare: *How do you handle secrets? How would you do blue/green or canary (Argo Rollouts)? How do you promote dev → prod? What if the DB migration fails?*
