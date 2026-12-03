# Kubernetes – Deployment (AWS EKS)

**विषय-सूची**

1. [परिचय](#1-परिचय)
2. [Deployment के Options और Steps](#2-deployment-के-options-और-steps)
3. [AWS EKS बनाम AWS ECS](#3-aws-eks-बनाम-aws-ecs)
4. [शुरुआती Project तैयार करना](#4-शुरुआती-project-तैयार-करना)
5. [AWS EKS Pricing पर एक Note](#5-aws-eks-pricing-पर-एक-note)
6. [AWS में उतरना](#6-aws-में-उतरना)
7. [EKS से Kubernetes Cluster बनाना और Configure करना](#7-eks-से-kubernetes-cluster-बनाना-और-configure-करना)
8. [Worker Nodes जोड़ना](#8-worker-nodes-जोड़ना)
9. [अपना Kubernetes Config Apply करना](#9-अपना-kubernetes-config-apply-करना)
10. [Volumes के साथ शुरुआत](#10-volumes-के-साथ-शुरुआत)
11. [EFS को Volume की तरह जोड़ना (CSI Volume Type के साथ)](#11-efs-को-volume-की-तरह-जोड़ना-csi-volume-type-के-साथ)
12. [EFS के लिए Persistent Volume बनाना](#12-efs-के-लिए-persistent-volume-बनाना)
13. [EFS Volume का उपयोग](#13-efs-volume-का-उपयोग)
14. [एक Challenge!](#14-एक-challenge)
15. [Challenge का Solution](#15-challenge-का-solution)
16. [Cleanup checklist (avoid AWS bills)](#16-cleanup-checklist-avoid-aws-bills)
17. [Resources](#17-resources)

---

## 1. परिचय

अब तक सब कुछ **Minikube** (local) पर चल रहा था। अब हम वही YAML एक **real cloud cluster** पर deploy करेंगे: **AWS EKS**।

**हम इसे क्यों पढ़ रहे हैं:** production K8s लगभग हमेशा managed service (EKS / AKS / GKE) पर चलता है। cloud में cluster, nodes, IAM, networking और storage एक-दूसरे से कैसे जुड़ते हैं, यह समझना core DevOps काम है।

---

## 2. Deployment के Options और Steps

Kubernetes infrastructure create नहीं करता (Getting Started)। दो options हैं:

| Custom data center / self-managed | Cloud provider |
| --------------------------------- | -------------- |
| सब कुछ खुद install और configure करें (machines, network, K8s software) – जैसे EC2 पर kubeadm, kops | **Managed service** आपके लिए cluster और nodes बना देती है: **AWS EKS**, Azure AKS, GKE |

Steps:
1. Cluster (control plane) create करें – EKS।
2. Worker nodes जोड़ें – EKS node group (EC2)।
3. `kubectl` को cluster की ओर point करें।
4. **वही** YAML files `kubectl apply` करें।

---

## 3. AWS EKS बनाम AWS ECS

| AWS EKS | AWS ECS |
| ------- | ------- |
| Managed **Kubernetes** service | AWS की **अपनी** container service |
| कोई AWS-specific syntax नहीं – standard K8s config | AWS-specific concepts (task definitions, services) |
| किसी भी K8s cluster पर portable | AWS में locked-in |

---

## 4. शुरुआती Project तैयार करना

- दो APIs: **Auth API** (internal, `ClusterIP`) और **Users API** (public, `LoadBalancer`), users **MongoDB Atlas** (cloud DB) में store होते हैं।
- Images build करके Docker Hub पर push करें:

```powershell
docker build -t <dockerhub-user>/kub-dep-users .
docker push <dockerhub-user>/kub-dep-users
```

- MongoDB connection details को env vars में डालें (`MONGODB_CONNECTION_URI`), Auth address DNS से (`auth-service.default:3000`)।

---

## 5. AWS EKS Pricing पर एक Note

EKS **free tier नहीं** है:
- ~**$0.10/hour per cluster** (control plane) ≈ $72/month।
- साथ में EC2 worker nodes, Load Balancers, EFS storage का अलग charge।

> Practice के तुरंत बाद **cluster, node group, load balancers और EFS delete कर दें**, वरना bill आएगा।

---

## 6. AWS में उतरना

- AWS account बनाएँ; console या AWS CLI इस्तेमाल करें।
- **AWS CLI** install करें और एक IAM user के access keys configure करें:

```powershell
aws configure
```

(Optional: **eksctl** CLI एक ही command में पूरा cluster बना सकता है – `eksctl create cluster`।)

---

## 7. EKS से Kubernetes Cluster बनाना और Configure करना

1. **Cluster के लिए IAM role** – IAM → Roles → AWS service → EKS → *EKS – Cluster* → `eksClusterRole`।
2. **Network (VPC)** – EKS docs का CloudFormation template इस्तेमाल करें (public + private subnets):
   `https://s3.us-west-2.amazonaws.com/amazon-eks/cloudformation/2020-10-29/amazon-eks-vpc-private-subnets.yaml`
3. **Cluster create करें** – EKS → Add cluster → name, K8s version, role, नया VPC & subnets, endpoint access *Public and private*।
4. **kubectl को cluster से connect करें** (`~/.kube/config` update होता है):

```powershell
aws eks --region <region> update-kubeconfig --name <cluster-name>
```

```powershell
kubectl get svc
```

`kubectl` अब Minikube की जगह EKS से बात करता है। (Switch करने के लिए `kubectl config get-contexts` / `use-context`।)

---

## 8. Worker Nodes जोड़ना

EKS → cluster → Compute → **Add Node Group**:
1. **Nodes के लिए IAM role** – AWS service → EC2 → ये policies attach करें:
   - `AmazonEKSWorkerNodePolicy`
   - `AmazonEKS_CNI_Policy`
   - `AmazonEC2ContainerRegistryReadOnly`
2. Instance type चुनें (जैसे `t3.small` – बहुत छोटा न लें, nodes को system Pods के लिए resources चाहिए), scaling (min/max/desired, जैसे 2)।
3. VPC के subnets चुनें।

EKS EC2 instances launch करता है जिनमें kubelet, kube-proxy, container runtime पहले से installed होते हैं, और उन्हें cluster से join करा देता है।

```powershell
kubectl get nodes
```

---

## 9. अपना Kubernetes Config Apply करना

Minikube वाला ही YAML:

```powershell
kubectl apply -f auth.yaml -f users.yaml
```

```powershell
kubectl get pods
```

```powershell
kubectl get services
```

- `type: LoadBalancer` अब एक **real AWS Elastic Load Balancer** बनाता है → `EXTERNAL-IP` एक public DNS name होता है (`xxx.elb.amazonaws.com`)। इसे Postman में इस्तेमाल करें।
- यही K8s की ताक़त है: local और cloud के बीच **कोई config change नहीं**।

---

## 10. Volumes के साथ शुरुआत

- `hostPath` / `emptyDir` multi-node cloud cluster के लिए फ़िट नहीं हैं (data per node/Pod होता है)।
- ऐसा storage चाहिए जो nodes & AZs के बीच shared हो → **AWS EFS** (Elastic File System, NFS-based, `ReadWriteMany`)।
- EFS को **CSI volume type** (Managing Data & Volumes) और **AWS EFS CSI driver** के ज़रिए इस्तेमाल करें।

---

## 11. EFS को Volume की तरह जोड़ना (CSI Volume Type के साथ)

1. Cluster में **EFS CSI driver install करें** (https://github.com/kubernetes-sigs/aws-efs-csi-driver से):

```powershell
kubectl apply -k "github.com/kubernetes-sigs/aws-efs-csi-driver/deploy/kubernetes/overlays/stable/?ref=release-1.7"
```

   (या console से EKS add-on की तरह install करें।)

2. EFS के लिए **Security group**: EC2 → Security Groups → cluster के VPC में एक बनाएँ, जिसमें VPC CIDR से **NFS (port 2049)** का inbound rule हो।
3. **EFS file system create करें**: EFS → Create → cluster VPC चुनें → Customize → हर subnet में mount targets, नए security group के साथ। **File system ID** (`fs-xxxx`) note कर लें।
---

## 12. EFS के लिए Persistent Volume बनाना

EFS CSI driver के लिए एक **StorageClass** + file system की ओर इशारा करता एक **PV**:

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: efs-sc
provisioner: efs.csi.aws.com
---
apiVersion: v1
kind: PersistentVolume
metadata:
  name: efs-pv
spec:
  capacity:
    storage: 5Gi                   # required field; EFS itself is elastic
  volumeMode: Filesystem
  accessModes:
    - ReadWriteMany                # many nodes can read/write
  storageClassName: efs-sc
  csi:
    driver: efs.csi.aws.com
    volumeHandle: fs-xxxxxxxx      # your EFS file system ID
```

---

## 13. EFS Volume का उपयोग

PV को claim करें और Pod में mount करें:

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: efs-pvc
spec:
  accessModes:
    - ReadWriteMany
  storageClassName: efs-sc
  resources:
    requests:
      storage: 5Gi
```

```yaml
# in the users deployment Pod spec
      containers:
        - name: users-api
          image: <dockerhub-user>/kub-dep-users:latest
          volumeMounts:
            - name: efs-vol
              mountPath: /app/users
      volumes:
        - name: efs-vol
          persistentVolumeClaim:
            claimName: efs-pvc
```

```powershell
kubectl apply -f users.yaml
```

Test: requests भेजें (जैसे users `/app/users` में log files लिख रहे हों), Pods को delete/scale करें (`kubectl scale deployment users-deployment --replicas=3`) – files फिर भी वहीं हैं और हर Pod में दिखती हैं। Data आप EFS console में भी देख सकते हैं।

अब सभी nodes के सभी Pods वही files share करते हैं, और Pod/node बदलने पर भी data बचा रहता है।

---

## 14. एक Challenge!

Deploy की हुई app को EKS पर **एक और microservice** (**Tasks API**) के साथ extend करें:
- उसकी image build करके Docker Hub पर push करें।
- उसका Deployment + `LoadBalancer` Service लिखें।
- उसे Auth API से cluster **DNS** (`auth-service.default`) के ज़रिए बात करनी चाहिए और वही data storage approach (MongoDB / env vars) इस्तेमाल करनी चाहिए।
- उसे EKS cluster पर apply करें और Postman से test करें।

---

## 15. Challenge का Solution

```yaml
# tasks.yaml
apiVersion: v1
kind: Service
metadata:
  name: tasks-service
spec:
  selector: { app: tasks }
  type: LoadBalancer
  ports:
    - protocol: TCP
      port: 80
      targetPort: 3000
---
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
        - name: tasks-api
          image: <dockerhub-user>/kub-dep-tasks:latest
          env:
            - name: MONGODB_CONNECTION_URI
              value: '<mongodb-atlas-uri>'
            - name: AUTH_API_ADDRESSS
              value: 'auth-service.default:3000'
```

```powershell
kubectl apply -f tasks.yaml
```

```powershell
kubectl get services
```

Postman में `tasks-service` का नया ELB address इस्तेमाल करें (पहले Users API से login करके token लें, और उसे `Authorization: Bearer <token>` के रूप में भेजें)।

> बेहतर practice: MongoDB URI को plain YAML में नहीं, **Secret** में रखें।

---

## 16. Cleanup checklist (avoid AWS bills)

```powershell
kubectl delete -f users.yaml -f auth.yaml
```

फिर AWS console में ये delete करें: **Node group → Cluster → EFS file system → Load balancers (अगर बचे हों) → CloudFormation VPC stack**।

## 17. Resources

- EKS user guide: https://docs.aws.amazon.com/eks/latest/userguide/
- Getting started (console): https://docs.aws.amazon.com/eks/latest/userguide/getting-started-console.html
- EFS CSI driver: https://github.com/kubernetes-sigs/aws-efs-csi-driver
- eksctl: https://eksctl.io/
