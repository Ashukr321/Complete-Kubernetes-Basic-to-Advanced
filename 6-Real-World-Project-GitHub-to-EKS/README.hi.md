# Real-World Project: From Code to Kubernetes on AWS

एक real team containerized app इस तरह ship करती है: developer code लिखता है, **GitHub** पर push करता है, **GitHub Actions** उसे test करता है, **Docker image** build करता है, **Amazon ECR** पर publish करता है, और **Amazon EKS** cluster पर deploy करता है जहाँ **Kubernetes** उसे run करता है, heal करता है और scale करता है। नीचे की हर file complete है। इन्हें एक नए repo में copy कर दीजिए और आपके पास working pipeline तैयार है।

![End-to-end flow: developer → GitHub → GitHub Actions → ECR → EKS → users (developer से users तक पूरा flow)](devops-flow.svg)

**विषय-सूची**

1. [हम क्या बना रहे हैं](#1-हम-क्या-बना-रहे-हैं)
2. [Tools और कौन क्या करता है](#2-tools-और-कौन-क्या-करता-है)
3. [Developer code लिखता है](#3-developer-code-लिखता-है)
4. [App को Dockerize कीजिए](#4-app-को-dockerize-कीजिए)
5. [GitHub पर push कीजिए](#5-github-पर-push-कीजिए)
6. [One-time AWS setup](#6-one-time-aws-setup)
7. [Kubernetes manifests](#7-kubernetes-manifests)
8. [CI/CD pipeline (GitHub Actions)](#8-cicd-pipeline-github-actions)
9. [Cluster के अंदर क्या होता है](#9-cluster-के-अंदर-क्या-होता-है)
10. [Operate कीजिए: logs, scaling, rollback](#10-operate-कीजिए-logs-scaling-rollback)
11. [Production checklist](#11-production-checklist)
12. [Cleanup (AWS का bill बचाइए)](#12-cleanup-aws-का-bill-बचाइए)
13. [Interview angle: "Explain your CI/CD pipeline"](#13-interview-angle-explain-your-cicd-pipeline)

---

## 1. हम क्या बना रहे हैं

एक छोटा सा **Task API** (Node.js) जिसमें `GET /api/tasks`, `POST /api/tasks` और एक `/healthz` endpoint है, और इसे बिल्कुल production service की तरह deploy करते हैं:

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

## 2. Tools और कौन क्या करता है

| Stage | Tool | काम |
| ----- | ---- | --- |
| Code | VS Code + Git | Developer code लिखता है, branch पर commit करता है |
| Source control | **GitHub** | Pull request, code review, protected `main` branch |
| CI/CD | **GitHub Actions** | `main` में हर merge पर: Test → image build → push → deploy |
| Packaging | **Docker** | App को एक immutable image में बदल देता है |
| Registry | **Amazon ECR** | Private image registry जिससे cluster image pull करता है |
| Auth | **IAM + OIDC** | GitHub को short-lived AWS credentials मिलते हैं, कोई access key store नहीं होती |
| Runtime | **Amazon EKS** (Kubernetes) | Pods run करता है, restart करता है, scale करता है, नए versions rollout करता है |
| Traffic | **AWS Load Balancer Controller → ALB**, Route 53 | Internet → Ingress → Service → Pods |
| Observe | `kubectl`, CloudWatch Container Insights | Logs, metrics, alerts |

---

## 3. Developer code लिखता है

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

Locally run कीजिए:

```bash
npm install
npm test
npm start          # http://localhost:3000/api/tasks
```

> In-memory `tasks` सिर्फ़ demo के लिए है। Real service data को database (RDS, DynamoDB) में store करती है, क्योंकि Pods किसी भी समय replace और scale हो सकते हैं।

---

## 4. App को Dockerize कीजिए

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

इसे उसी तरह build और run कीजिए जैसे Kubernetes करेगा:

```bash
docker build -t task-api:local .
docker run --rm -p 3000:3000 task-api:local
curl localhost:3000/healthz
```

ये choices क्यों:
- **Small base image** (`alpine`) → हर node पर faster pull, कम CVEs।
- **`npm ci --omit=dev`** → lock file के exact versions, production में test tools नहीं।
- **`USER node`** → container root के रूप में run नहीं होता।
- **Image में कोई secrets नहीं** → config runtime पर Kubernetes से आता है।

---

## 5. GitHub पर push कीजिए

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
2. Branch को commit और push कीजिए, फिर एक **Pull Request** open कीजिए।
3. GitHub Actions PR पर **tests** run करता है। Reviewer approve करता है।
4. `main` में merge कीजिए। इससे **build + deploy** trigger होता है।

`main` को protect कीजिए (Settings → Branches): PR, एक review और green checks ज़रूरी कीजिए। Production में कोई सीधे push नहीं करता।

---

## 6. One-time AWS setup

यह platform/DevOps engineer एक बार करता है। Region `ap-south-1` (Mumbai) इस्तेमाल किया है; अपना region लगा लीजिए।

**1. ECR repository (जहाँ images रहती हैं)**

```bash
aws ecr create-repository --repository-name task-api --image-scanning-configuration scanOnPush=true --region ap-south-1
```

**2. `eksctl` से EKS cluster**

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

Managed node groups को `AmazonEC2ContainerRegistryReadOnly` policy मिलती है, इसलिए nodes बिना extra setup के **ECR से pull** कर सकते हैं।

**3. AWS Load Balancer Controller** (यह `Ingress` को ALB में बदलता है)। इसे Helm से install कीजिए, official guide follow करके: https://docs.aws.amazon.com/eks/latest/userguide/lbc-helm.html

**4. GitHub Actions को बिना access keys के AWS में आने दीजिए (OIDC)**

- IAM → Identity providers → `token.actions.githubusercontent.com` add कीजिए (audience `sts.amazonaws.com`)।
- एक role `github-deploy-task-api` बनाइए जिसकी trust policy सिर्फ़ आपके repo को allow करे:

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

- Permissions: `task-api` ECR repo में push और `eks:DescribeCluster`।
- Role को Kubernetes के **अंदर** भी access दीजिए, EKS access entry से, सिर्फ़ एक namespace तक सीमित:

```bash
aws eks create-access-entry --cluster-name demo-cluster \
  --principal-arn arn:aws:iam::<ACCOUNT_ID>:role/github-deploy-task-api
aws eks associate-access-policy --cluster-name demo-cluster \
  --principal-arn arn:aws:iam::<ACCOUNT_ID>:role/github-deploy-task-api \
  --policy-arn arn:aws:eks::aws:cluster-access-policy/AmazonEKSEditPolicy \
  --access-scope type=namespace,namespaces=task-api
```

- Role ARN को GitHub secret `AWS_DEPLOY_ROLE_ARN` के नाम से save कीजिए।

> Namespace एक बार हाथ से बनाइए (`kubectl apply -f k8s/00-namespace.yaml`): deploy role उसी namespace तक scoped है और उसे create नहीं कर सकता।

---

## 7. Kubernetes manifests

`k8s/00-namespace.yaml` (`00-` prefix की वजह से `kubectl apply -f k8s/` इसे सबसे पहले create करता है)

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

`k8s/deployment.yaml` (`IMAGE_PLACEHOLDER` को pipeline उस commit से बनी exact image से replace कर देती है)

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

हर job क्या prove करता है:

| Job | कब चलता है | कब fail होता है |
| --- | ------- | ---------- |
| `test` | हर PR और push पर | कोई unit test टूट जाए, तो PR merge नहीं हो सकता |
| `build-and-push` | सिर्फ़ `main` पर | image build नहीं होती या push नहीं हो पाती |
| `deploy` | image बन जाने के बाद | नए Pods 180s में **Ready** नहीं होते, तो pipeline red हो जाती है और पुराने Pods serve करते रहते हैं |

**Images को हमेशा git commit SHA से tag कीजिए, सिर्फ़ `latest` से कभी नहीं।** फिर हर running Pod को एक exact commit तक trace किया जा सकता है, और rollback का मतलब बस "पिछला tag deploy करो"।

> **GitOps alternative:** CI से `kubectl apply` करने की बजाय, pipeline नया image tag एक config repo में commit करती है और **Argo CD** (cluster के अंदर चलता है) उसे sync कर देता है। CI को कभी cluster credentials की ज़रूरत नहीं पड़ती, और Git ही single source of truth होता है। ज़्यादातर बड़ी teams यहीं पहुँचती हैं।

---

## 9. Cluster के अंदर क्या होता है

जब deploy job `kubectl apply` चलाता है:

1. **kube-apiserver** GitHub role को authenticate करता है (EKS access entry) और नया Deployment spec **etcd** में store करता है।
2. **Deployment controller** को नया Pod template दिखता है और वह एक नया **ReplicaSet** बनाता है।
3. **Scheduler** हर नए Pod के लिए एक worker node चुनता है (`requests` के हिसाब से enough CPU/memory वाला)।
4. उस node का **kubelet** **containerd** से कहता है कि **ECR से image pull** करे और container start करे।
5. **Readiness probe** pass होता है, तो Pod Service endpoints और ALB target group में add हो जाता है।
6. तभी एक पुराना Pod हटाया जाता है (`maxUnavailable: 0`), और यह तब तक repeat होता है जब तक सारे 3 Pods नए version पर न चलने लगें।

जब user API call करता है:

```
User ─► Route 53 (api.example.com) ─► ALB (created from the Ingress)
     ─► Pod IP directly (target-type: ip) ─► container :3000
```

Self-healing और scaling, बिना किसी के कुछ किए:
- Container crash हुआ → kubelet उसे **restart** करता है।
- Node मर गया → उसके Pods healthy nodes पर **reschedule** हो जाते हैं।
- CPU 70% से ऊपर → **HPA** Pods add करता है (10 तक)। अगर nodes full हैं, तो Cluster Autoscaler या Karpenter nodes add करता है।

---

## 10. Operate कीजिए: logs, scaling, rollback

```bash
kubectl -n task-api get pods,svc,ingress,hpa
kubectl -n task-api logs deploy/task-api -f
kubectl -n task-api describe pod <pod-name>        # events: image pull errors, probe failures
kubectl -n task-api rollout history deployment/task-api
kubectl -n task-api rollout undo deployment/task-api   # instant rollback
kubectl -n task-api get ingress task-api -o jsonpath='{.status.loadBalancer.ingress[0].hostname}'
```

Common failures और कहाँ देखना है:

| Symptom | Likely cause | Fix |
| ------- | ------------ | --- |
| `ImagePullBackOff` | गलत tag, या node role ECR read नहीं कर सकता | image URI और node IAM policy check कीजिए |
| `CrashLoopBackOff` | app start पर ही crash हो रही है (env/config missing) | `kubectl logs --previous` |
| Pods `Running` हैं पर `0/1 READY` | readiness probe fail हो रहा है | `/healthz` और port check कीजिए |
| Ingress को address नहीं मिला | Load Balancer Controller missing है, या subnets tagged नहीं हैं | controller logs, subnet tags `kubernetes.io/role/elb` |
| Pipeline `rollout status` पर अटका है | नए Pods कभी Ready नहीं होते | `kubectl describe pod`, फिर rollback कीजिए |

---

## 11. Production checklist

- [ ] Images commit SHA से tagged और scanned (ECR scan on push / CI में Trivy)
- [ ] GitHub में कोई long-lived AWS keys नहीं: सिर्फ़ **OIDC role**
- [ ] हर container पर `requests`/`limits`, readiness और liveness probes
- [ ] `replicas ≥ 2`, AZs में spread, node upgrades के लिए PodDisruptionBudget
- [ ] Secrets **AWS Secrets Manager** में (External Secrets Operator), Git में नहीं
- [ ] ALB पर ACM certificate के साथ HTTPS, और Route 53 record
- [ ] Logs और metrics CloudWatch Container Insights या Prometheus + Grafana में, plus alerts
- [ ] अलग `dev` / `staging` / `prod` (namespaces या clusters), same pipeline से promote होते हैं
- [ ] GitHub में `production` environment पर manual approval

---

## 12. Cleanup (AWS का bill बचाइए)

```bash
kubectl delete -f k8s/                 # deletes the ALB created by the Ingress
eksctl delete cluster -f cluster.yaml  # control plane, nodes, VPC
aws ecr delete-repository --repository-name task-api --force --region ap-south-1
```

EKS का control plane लगभग $0.10/hour पड़ता है, ऊपर से EC2 nodes और ALB का cost, इसलिए practice के बाद delete कर दीजिए।

---

## 13. Interview angle: "Explain your CI/CD pipeline"

एक strong answer diagram वाले ही path पर चलता है:

> "Developers feature branches पर काम करते हैं और pull requests open करते हैं। GitHub Actions हर PR पर unit tests run करता है, और `main` protected है। Merge होने पर pipeline Docker image build करती है, उसे commit SHA से tag करती है, scan करती है और ECR पर push करती है। AWS access OIDC से होता है, इसलिए कोई keys store नहीं होतीं। Deploy job हमारे Kubernetes manifests में image update करता है और उन्हें EKS पर apply करता है। Deployment readiness probes और `maxUnavailable: 0` के साथ rolling update करता है, इसलिए कोई downtime नहीं होता, और job `rollout status` पर wait करता है, तो bad release pipeline fail कर देती है जबकि पुराने Pods serve करते रहते हैं। Traffic Route 53 और AWS Load Balancer Controller से managed ALB के through आता है। HPA CPU के basis पर Pods scale करता है, और Karpenter nodes add करता है। Rollback के लिए हम `kubectl rollout undo` चलाते हैं या पिछला SHA redeploy करते हैं। हम deploys को Argo CD पर shift कर रहे हैं ताकि Git source of truth रहे।"

Follow-ups जिनकी तैयारी करनी चाहिए: *Secrets कैसे handle करते हो? Blue/green या canary कैसे करोगे (Argo Rollouts)? dev → prod कैसे promote करते हो? अगर DB migration fail हो जाए तो?*
