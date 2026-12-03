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

So far everything ran on **Minikube** (local). Now we deploy the same YAML to a **real cloud cluster**: **AWS EKS**.

**Why we study it:** production K8s almost always runs on a managed service (EKS / AKS / GKE). Learning how cluster, nodes, IAM, networking and storage fit together in the cloud is core DevOps work.

---

## 2. Deployment Options & Steps

Kubernetes doesn't create infrastructure (Getting Started). Two options:

| Custom data center / self-managed | Cloud provider |
| --------------------------------- | -------------- |
| Install & configure everything yourself (machines, network, K8s software) – e.g. kubeadm, kops on EC2 | **Managed service** creates cluster & nodes for you: **AWS EKS**, Azure AKS, GKE |

Steps:
1. Create the cluster (control plane) – EKS.
2. Add worker nodes – EKS node group (EC2).
3. Point `kubectl` at the cluster.
4. `kubectl apply` the **same** YAML files.

---

## 3. AWS EKS vs AWS ECS

| AWS EKS | AWS ECS |
| ------- | ------- |
| Managed **Kubernetes** service | AWS's **own** container service |
| No AWS-specific syntax – standard K8s config | AWS-specific concepts (task definitions, services) |
| Portable to any K8s cluster | Locked into AWS |

---

## 4. Preparing the Starting Project

- Two APIs: **Auth API** (internal, `ClusterIP`) and **Users API** (public, `LoadBalancer`), users stored in **MongoDB Atlas** (cloud DB).
- Build & push images to Docker Hub:

```powershell
docker build -t <dockerhub-user>/kub-dep-users .
docker push <dockerhub-user>/kub-dep-users
```

- Put the MongoDB connection details into env vars (`MONGODB_CONNECTION_URI`), Auth address via DNS (`auth-service.default:3000`).

---

## 5. A Note on AWS EKS Pricing

EKS is **not free tier**:
- ~**$0.10/hour per cluster** (control plane) ≈ $72/month.
- Plus EC2 worker nodes, Load Balancers, EFS storage.

> **Delete the cluster, node group, load balancers and EFS** right after practising to avoid charges.

---

## 6. Diving Into AWS

- Create an AWS account; use the console or AWS CLI.
- Install **AWS CLI** and configure access keys of an IAM user:

```powershell
aws configure
```

(Optional: **eksctl** CLI can create a whole cluster with one command – `eksctl create cluster`.)

---

## 7. Creating & Configuring the Kubernetes Cluster with EKS

1. **IAM role for the cluster** – IAM → Roles → AWS service → EKS → *EKS – Cluster* → `eksClusterRole`.
2. **Network (VPC)** – use the CloudFormation template from the EKS docs (public + private subnets):
   `https://s3.us-west-2.amazonaws.com/amazon-eks/cloudformation/2020-10-29/amazon-eks-vpc-private-subnets.yaml`
3. **Create cluster** – EKS → Add cluster → name, K8s version, role, the new VPC & subnets, endpoint access *Public and private*.
4. **Connect kubectl** to the cluster (updates `~/.kube/config`):

```powershell
aws eks --region <region> update-kubeconfig --name <cluster-name>
```

```powershell
kubectl get svc
```

`kubectl` now talks to EKS instead of Minikube. (`kubectl config get-contexts` / `use-context` to switch.)

---

## 8. Adding Worker Nodes

EKS → cluster → Compute → **Add Node Group**:
1. **IAM role for nodes** – AWS service → EC2 → attach policies:
   - `AmazonEKSWorkerNodePolicy`
   - `AmazonEKS_CNI_Policy`
   - `AmazonEC2ContainerRegistryReadOnly`
2. Choose instance type (e.g. `t3.small` – not too small, nodes need resources for system Pods), scaling (min/max/desired, e.g. 2).
3. Subnets from the VPC.

EKS launches EC2 instances with kubelet, kube-proxy, container runtime already installed and joins them to the cluster.

```powershell
kubectl get nodes
```

---

## 9. Applying Our Kubernetes Config

Same YAML as on Minikube:

```powershell
kubectl apply -f auth.yaml -f users.yaml
```

```powershell
kubectl get pods
```

```powershell
kubectl get services
```

- `type: LoadBalancer` now creates a **real AWS Elastic Load Balancer** → `EXTERNAL-IP` is a public DNS name (`xxx.elb.amazonaws.com`). Use it in Postman.
- That's the power of K8s: **no config changes** between local and cloud.

---

## 10. Getting Started with Volumes

- `hostPath` / `emptyDir` don't fit a multi-node cloud cluster (data per node/Pod).
- Need storage shared across nodes & AZs → **AWS EFS** (Elastic File System, NFS-based, `ReadWriteMany`).
- Use EFS via the **CSI volume type** (Managing Data & Volumes) and the **AWS EFS CSI driver**.

---

## 11. Adding EFS as a Volume (with the CSI Volume Type)

1. **Install the EFS CSI driver** in the cluster (from https://github.com/kubernetes-sigs/aws-efs-csi-driver):

```powershell
kubectl apply -k "github.com/kubernetes-sigs/aws-efs-csi-driver/deploy/kubernetes/overlays/stable/?ref=release-1.7"
```

   (Or install it as an EKS add-on from the console.)

2. **Security group** for EFS: EC2 → Security Groups → create one in the cluster's VPC with inbound rule **NFS (port 2049)** from the VPC CIDR.
3. **Create the EFS file system**: EFS → Create → choose the cluster VPC → Customize → mount targets in each subnet with the new security group. Note the **File system ID** (`fs-xxxx`).
---

## 12. Creating a Persistent Volume for EFS

A **StorageClass** for the EFS CSI driver + a **PV** pointing at the file system:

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

Claim the PV and mount it in the Pod:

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

Test: send requests (e.g. users writing log files to `/app/users`), delete/scale Pods (`kubectl scale deployment users-deployment --replicas=3`) – the files are still there and visible in every Pod. You can also see the data in the EFS console.

Now all Pods on all nodes share the same files, and data survives Pod/node replacement.

---

## 14. A Challenge!

Extend the deployed app with **one more microservice** on EKS (the **Tasks API**):
- Build & push its image to Docker Hub.
- Write its Deployment + `LoadBalancer` Service.
- It must talk to the Auth API via cluster **DNS** (`auth-service.default`) and use the same data storage approach (MongoDB / env vars).
- Apply it to the EKS cluster and test it with Postman.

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

Use the new ELB address of `tasks-service` in Postman (login first via Users API to get a token, send it as `Authorization: Bearer <token>`).

> Better practice: put the MongoDB URI in a **Secret**, not plain YAML.

---

## 16. Cleanup checklist (avoid AWS bills)

```powershell
kubectl delete -f users.yaml -f auth.yaml
```

Then in the AWS console delete: **Node group → Cluster → EFS file system → Load balancers (if left) → CloudFormation VPC stack**.

## 17. Resources

- EKS user guide: https://docs.aws.amazon.com/eks/latest/userguide/
- Getting started (console): https://docs.aws.amazon.com/eks/latest/userguide/getting-started-console.html
- EFS CSI driver: https://github.com/kubernetes-sigs/aws-efs-csi-driver
- eksctl: https://eksctl.io/
