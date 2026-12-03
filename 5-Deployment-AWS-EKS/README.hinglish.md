# Kubernetes – Deployment (AWS EKS)

**Contents**

1. [Introduction](#1-introduction)
2. [Deployment Options & Steps](#2-deployment-options--steps)
3. [AWS EKS vs AWS ECS](#3-aws-eks-vs-aws-ecs)
4. [Preparing the Starting Project](#4-preparing-the-starting-project)
5. [A Note on AWS EKS Pricing](#5-a-note-on-aws-eks-pricing)
6. [Diving Into AWS](#6-diving-into-aws)
7. [Creating & Configuring the Kubernetes Cluster with EKS](#7-creating--configuring-the-kubernetes-cluster-with-eks)
8. [Adding Worker Nodes](#8-adding-worker-nodes)
9. [Applying Our Kubernetes Config](#9-applying-our-kubernetes-config)
10. [Getting Started with Volumes](#10-getting-started-with-volumes)
11. [Adding EFS as a Volume (with the CSI Volume Type)](#11-adding-efs-as-a-volume-with-the-csi-volume-type)
12. [Creating a Persistent Volume for EFS](#12-creating-a-persistent-volume-for-efs)
13. [Using the EFS Volume](#13-using-the-efs-volume)
14. [A Challenge!](#14-a-challenge)
15. [Challenge Solution](#15-challenge-solution)
16. [Cleanup checklist (avoid AWS bills)](#16-cleanup-checklist-avoid-aws-bills)
17. [Resources](#17-resources)

---

## 1. Introduction

Ab tak sab kuch **Minikube** (local) par chal raha tha. Ab hum wahi YAML ek **real cloud cluster** par deploy karenge: **AWS EKS**.

**Hum ye kyun padh rahe hain:** production K8s lagbhag hamesha managed service (EKS / AKS / GKE) par chalta hai. Cloud mein cluster, nodes, IAM, networking aur storage ek-dusre se kaise judte hain, ye samajhna core DevOps kaam hai.

---

## 2. Deployment Options & Steps

Kubernetes infrastructure create nahi karta (Getting Started). Do options hain:

| Custom data center / self-managed | Cloud provider |
| --------------------------------- | -------------- |
| Sab kuch khud install & configure karo (machines, network, K8s software) – jaise EC2 par kubeadm, kops | **Managed service** aapke liye cluster aur nodes bana deti hai: **AWS EKS**, Azure AKS, GKE |

Steps:
1. Cluster (control plane) create karo – EKS.
2. Worker nodes add karo – EKS node group (EC2).
3. `kubectl` ko cluster par point karo.
4. **Wahi** YAML files `kubectl apply` karo.

---

## 3. AWS EKS vs AWS ECS

| AWS EKS | AWS ECS |
| ------- | ------- |
| Managed **Kubernetes** service | AWS ki **apni** container service |
| Koi AWS-specific syntax nahi – standard K8s config | AWS-specific concepts (task definitions, services) |
| Kisi bhi K8s cluster par portable | AWS mein locked-in |

---

## 4. Preparing the Starting Project

- Do APIs: **Auth API** (internal, `ClusterIP`) aur **Users API** (public, `LoadBalancer`), users **MongoDB Atlas** (cloud DB) mein store hote hain.
- Images build karke Docker Hub par push karo:

```powershell
docker build -t <dockerhub-user>/kub-dep-users .
docker push <dockerhub-user>/kub-dep-users
```

- MongoDB connection details env vars mein daalo (`MONGODB_CONNECTION_URI`), Auth address DNS se (`auth-service.default:3000`).

---

## 5. A Note on AWS EKS Pricing

EKS **free tier nahi** hai:
- ~**$0.10/hour per cluster** (control plane) ≈ $72/month.
- Saath mein EC2 worker nodes, Load Balancers, EFS storage ka alag charge.

> Practice ke turant baad **cluster, node group, load balancers aur EFS delete kar do**, warna bill aayega.

---

## 6. Diving Into AWS

- AWS account banao; console ya AWS CLI use karo.
- **AWS CLI** install karo aur ek IAM user ke access keys configure karo:

```powershell
aws configure
```

(Optional: **eksctl** CLI ek hi command mein poora cluster bana sakta hai – `eksctl create cluster`.)

---

## 7. Creating & Configuring the Kubernetes Cluster with EKS

1. **Cluster ke liye IAM role** – IAM → Roles → AWS service → EKS → *EKS – Cluster* → `eksClusterRole`.
2. **Network (VPC)** – EKS docs ka CloudFormation template use karo (public + private subnets):
   `https://s3.us-west-2.amazonaws.com/amazon-eks/cloudformation/2020-10-29/amazon-eks-vpc-private-subnets.yaml`
3. **Cluster create karo** – EKS → Add cluster → name, K8s version, role, naya VPC & subnets, endpoint access *Public and private*.
4. **kubectl ko cluster se connect karo** (`~/.kube/config` update hota hai):

```powershell
aws eks --region <region> update-kubeconfig --name <cluster-name>
```

```powershell
kubectl get svc
```

`kubectl` ab Minikube ki jagah EKS se baat karta hai. (Switch karne ke liye `kubectl config get-contexts` / `use-context`.)

---

## 8. Adding Worker Nodes

EKS → cluster → Compute → **Add Node Group**:
1. **Nodes ke liye IAM role** – AWS service → EC2 → ye policies attach karo:
   - `AmazonEKSWorkerNodePolicy`
   - `AmazonEKS_CNI_Policy`
   - `AmazonEC2ContainerRegistryReadOnly`
2. Instance type chuno (jaise `t3.small` – bahut chhota mat lo, nodes ko system Pods ke liye resources chahiye), scaling (min/max/desired, jaise 2).
3. VPC ke subnets chuno.

EKS EC2 instances launch karta hai jinmein kubelet, kube-proxy, container runtime pehle se installed hote hain, aur unhe cluster se join kara deta hai.

```powershell
kubectl get nodes
```

---

## 9. Applying Our Kubernetes Config

Minikube wala hi YAML:

```powershell
kubectl apply -f auth.yaml -f users.yaml
```

```powershell
kubectl get pods
```

```powershell
kubectl get services
```

- `type: LoadBalancer` ab ek **real AWS Elastic Load Balancer** banata hai → `EXTERNAL-IP` ek public DNS name hota hai (`xxx.elb.amazonaws.com`). Isse Postman mein use karo.
- Yehi K8s ki power hai: local aur cloud ke beech **koi config change nahi**.

---

## 10. Getting Started with Volumes

- `hostPath` / `emptyDir` multi-node cloud cluster ke liye fit nahi hain (data per node/Pod hota hai).
- Aisa storage chahiye jo nodes & AZs ke beech shared ho → **AWS EFS** (Elastic File System, NFS-based, `ReadWriteMany`).
- EFS ko **CSI volume type** (Managing Data & Volumes) aur **AWS EFS CSI driver** ke through use karo.

---

## 11. Adding EFS as a Volume (with the CSI Volume Type)

1. Cluster mein **EFS CSI driver install karo** (https://github.com/kubernetes-sigs/aws-efs-csi-driver se):

```powershell
kubectl apply -k "github.com/kubernetes-sigs/aws-efs-csi-driver/deploy/kubernetes/overlays/stable/?ref=release-1.7"
```

   (Ya console se EKS add-on ki tarah install karo.)

2. EFS ke liye **Security group**: EC2 → Security Groups → cluster ke VPC mein ek banao, jisme VPC CIDR se **NFS (port 2049)** ka inbound rule ho.
3. **EFS file system create karo**: EFS → Create → cluster VPC chuno → Customize → har subnet mein mount targets, naye security group ke saath. **File system ID** (`fs-xxxx`) note kar lo.
---

## 12. Creating a Persistent Volume for EFS

EFS CSI driver ke liye ek **StorageClass** + file system ko point karta hua ek **PV**:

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

## 13. Using the EFS Volume

PV ko claim karo aur Pod mein mount karo:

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

Test: requests bhejo (jaise users `/app/users` mein log files likh rahe hain), Pods ko delete/scale karo (`kubectl scale deployment users-deployment --replicas=3`) – files phir bhi wahin hain aur har Pod mein dikhti hain. Data aap EFS console mein bhi dekh sakte ho.

Ab saare nodes ke saare Pods same files share karte hain, aur Pod/node replace hone par bhi data bacha rehta hai.

---

## 14. A Challenge!

Deploy ki hui app ko EKS par **ek aur microservice** (**Tasks API**) ke saath extend karo:
- Uski image build karke Docker Hub par push karo.
- Uska Deployment + `LoadBalancer` Service likho.
- Use Auth API se cluster **DNS** (`auth-service.default`) ke through baat karni chahiye aur wahi data storage approach (MongoDB / env vars) use karni chahiye.
- Use EKS cluster par apply karo aur Postman se test karo.

---

## 15. Challenge Solution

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

Postman mein `tasks-service` ka naya ELB address use karo (pehle Users API se login karke token lo, aur use `Authorization: Bearer <token>` ke roop mein bhejo).

> Better practice: MongoDB URI ko plain YAML mein nahi, **Secret** mein rakho.

---

## 16. Cleanup checklist (avoid AWS bills)

```powershell
kubectl delete -f users.yaml -f auth.yaml
```

Phir AWS console mein ye delete karo: **Node group → Cluster → EFS file system → Load balancers (agar bache hon) → CloudFormation VPC stack**.

## 17. Resources

- EKS user guide: https://docs.aws.amazon.com/eks/latest/userguide/
- Getting started (console): https://docs.aws.amazon.com/eks/latest/userguide/getting-started-console.html
- EFS CSI driver: https://github.com/kubernetes-sigs/aws-efs-csi-driver
- eksctl: https://eksctl.io/
