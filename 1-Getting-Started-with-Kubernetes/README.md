# Getting Started with Kubernetes

**Contents**

1. [Introduction](#1-introduction)
2. [More Problems with Manual Deployment](#2-more-problems-with-manual-deployment)
3. [Why Kubernetes? (Why we study it)](#3-why-kubernetes-why-we-study-it)
4. [What Is Kubernetes Exactly?](#4-what-is-kubernetes-exactly)
5. [Kubernetes: Architecture & Core Concepts](#5-kubernetes-architecture--core-concepts)
6. [Kubernetes will NOT manage your Infrastructure!](#6-kubernetes-will-not-manage-your-infrastructure)
7. [A Closer Look at the Worker Nodes](#7-a-closer-look-at-the-worker-nodes)
8. [A Closer Look at the Master Node (Control Plane)](#8-a-closer-look-at-the-master-node-control-plane)
9. [Important Terms & Concepts](#9-important-terms--concepts)
10. [Kubernetes Core Concepts – Self-check](#10-kubernetes-core-concepts--self-check)
11. [Resources](#11-resources)

---

## 1. Introduction

So far we have containerized apps with **Docker** and run them with `docker run` / `docker compose`.
That works on **one machine**. Real production systems run **many containers across many machines**, and need to stay up when things fail.

These notes answer:
- What goes wrong when we deploy containers by hand?
- What is Kubernetes and what problem does it solve?
- How is a Kubernetes cluster built (architecture)?
- Which words (Pod, Node, Cluster, Service…) we must know before writing YAML.

---

## 2. More Problems with Manual Deployment

Imagine you deploy containers yourself on a few servers (e.g. AWS EC2) by SSH-ing in and running `docker run`.

| Problem | What happens |
| ------- | ------------ |
| **Containers crash / go down** | Nobody restarts them automatically. You must notice and fix it by hand. |
| **Traffic spikes** | You need more container instances. Adding them manually is slow and error-prone. |
| **Traffic drops** | Extra containers keep running and cost money. |
| **Uneven load** | Incoming traffic isn't spread evenly across instances unless you set up a load balancer yourself. |
| **Server (host) dies** | Containers on it are gone; you must re-create them elsewhere. |
| **Updates / rollbacks** | Rolling out a new image version without downtime is a manual, risky process. |
| **Many servers, many containers** | Hard to track what runs where, configuration drifts between machines. |

> Cloud services like **AWS ECS** solve some of this, but you get **locked into that provider's** config format and tooling.

---

## 3. Why Kubernetes? (Why we study it)

Kubernetes solves the problems above in a **standard, provider-independent** way:

1. **Self-healing** – crashed containers are restarted / replaced automatically.
2. **Auto-scaling** – add or remove container instances based on load.
3. **Load balancing** – traffic is distributed across all healthy instances.
4. **Rolling updates & rollbacks** – ship new versions with zero downtime, roll back if broken.
5. **Declarative config** – you describe the *desired state* in YAML; Kubernetes keeps reality matching it.
6. **Portable / no vendor lock-in** – the same config works on AWS (EKS), Azure (AKS), GCP (GKE), on-prem, or your laptop (Minikube, kind).
7. **Industry standard** – it is *the* container orchestration tool. Most DevOps / Cloud / SRE / Backend jobs expect it.

**Why it matters for a DevOps career:** CI/CD pipelines, GitOps (Argo CD), Helm, service meshes, monitoring (Prometheus) — almost all modern tooling is built around Kubernetes.

---

## 4. What Is Kubernetes Exactly?

> **Kubernetes (K8s)** is an open-source system for **automating the deployment, scaling and management of containerized applications**.

- Created by Google (based on its internal system *Borg*), now maintained by the **CNCF**.
- "K8s" = K + 8 letters + s.
- It is a **container orchestrator** — it does not build images, Docker (or another tool) does that.

What Kubernetes is **NOT**:
- ❌ Not a cloud provider (it runs *on* clouds).
- ❌ Not a single tool or service you buy — it is a collection of concepts & components.
- ❌ Not a replacement for Docker images — it *runs* containers made from images.

Think of it like **Docker Compose for multiple machines**, plus self-healing and scaling.

You write a config (desired state) → Kubernetes makes it happen and keeps it that way:

```yaml
# desired state: "I want 3 copies of my app running"
apiVersion: apps/v1
kind: Deployment
metadata:
  name: my-app
spec:
  replicas: 3
  selector:
    matchLabels: { app: my-app }
  template:
    metadata:
      labels: { app: my-app }
    spec:
      containers:
        - name: my-app
          image: myuser/my-app:1.0
```

---

## 5. Kubernetes: Architecture & Core Concepts

A Kubernetes setup is called a **Cluster**. A cluster = **one Master Node (Control Plane)** + **one or more Worker Nodes**.

```mermaid
flowchart TB
    User["👤 You / kubectl<br/>(YAML config)"] --> API

    subgraph CP["Master Node (Control Plane)"]
        API["kube-apiserver"]
        SCH["kube-scheduler"]
        CM["kube-controller-manager"]
        CCM["cloud-controller-manager"]
        ETCD[("etcd<br/>cluster state")]
        API <--> ETCD
        SCH --> API
        CM --> API
        CCM --> API
    end

    subgraph W1["Worker Node 1"]
        K1["kubelet"]
        P1["kube-proxy"]
        subgraph PodA["Pod"]
            C1["Container"]
        end
        subgraph PodB["Pod"]
            C2["Container"]
        end
    end

    subgraph W2["Worker Node 2"]
        K2["kubelet"]
        P2["kube-proxy"]
        subgraph PodC["Pod"]
            C3["Container"]
        end
    end

    API <--> K1
    API <--> K2
    Internet(("🌐 Users / Traffic")) --> P1
    Internet --> P2
    CCM -.-> Cloud["☁️ Cloud Provider API<br/>(LB, disks, VMs)"]
```

Text version:

```
                 ┌──────────────── Cluster ────────────────┐
  kubectl ─────► │  MASTER NODE (Control Plane)             │
                 │   API Server · Scheduler · Controllers   │
                 │   etcd (stores cluster state)            │
                 │           │                              │
                 │     ┌─────┴──────┬───────────────┐       │
                 │  WORKER NODE 1  WORKER NODE 2   ...      │
                 │  kubelet        kubelet                  │
                 │  kube-proxy     kube-proxy               │
                 │  [Pod][Pod]     [Pod]                    │
                 │   └ container    └ container             │
                 └──────────────────────────────────────────┘
```

### Core building blocks

| Concept | Meaning |
| ------- | ------- |
| **Cluster** | The whole set of machines (nodes) managed by Kubernetes. |
| **Node** | A machine (physical or VM). Either Master or Worker. |
| **Master Node / Control Plane** | The "brain": decides what runs where, watches & controls workers. |
| **Worker Node** | Runs your app containers inside Pods. |
| **Pod** | Smallest unit in K8s; wraps one (or more) containers + shared volumes/network. |
| **Container** | Your Docker container, running inside a Pod. |
| **Proxy / Config** | Network rules that let Pods talk to each other and to the outside world. |

**Flow:** you send desired state → API Server saves it in etcd → Scheduler picks a worker node → kubelet on that node starts the Pod → controllers keep watching and fix any drift.

---

## 6. Kubernetes will NOT manage your Infrastructure!

Important mindset: **Kubernetes manages your Pods/containers, not your machines.**

| **You (or your cloud provider) must do** | **Kubernetes does** |
| ---------------------------------------- | ------------------- |
| Create the cluster & node instances (servers / VMs) | Create, start, stop Pods |
| Install the API server, kubelet & other K8s software on nodes | Monitor Pods, restart / replace failed ones |
| Create other resources: load balancers, file systems, networking | Scale Pods up/down |
| Security, OS updates of the machines | Use the resources you provided to reach the desired state |

**Managed services** (AWS **EKS**, Azure **AKS**, Google **GKE**) or tools like **kops / kubeadm / eksctl** take care of the infrastructure part for you.
Locally we use **Minikube** (or kind / Docker Desktop) to get a 1-node cluster.

---

## 7. A Closer Look at the Worker Nodes

A **Worker Node** = one machine/VM (e.g. an EC2 instance) managed by the Master Node. It hosts Pods.

Components running on every worker node:

| Component | Role |
| --------- | ---- |
| **Container runtime** (Docker / containerd / CRI-O) | Actually runs the containers. |
| **kubelet** | Agent that talks to the Master; makes sure the Pods assigned to this node are running and healthy. |
| **kube-proxy** | Manages network rules so Pods can receive traffic (from other Pods and the outside world). |
| **Pods** | One or more per node; each Pod holds one or more containers + resources (volumes). |

```
Worker Node
├── kubelet          ← talks to Master
├── kube-proxy       ← networking
├── container runtime
├── Pod
│   ├── container (your app)
│   └── volume
└── Pod
    └── container
```

- Different Pods on the same node can run different apps, or multiple copies of the same app.
- Pods are **ephemeral** — they can be killed and replaced any time (new IP!).

---

## 8. A Closer Look at the Master Node (Control Plane)

The Master Node runs the **Control Plane**: the services that manage the whole cluster. (In bigger clusters the control plane may be spread over multiple machines for high availability.)

| Component | Role |
| --------- | ---- |
| **kube-apiserver** | The front door. Every request (from `kubectl`, kubelets, controllers) goes through it. |
| **etcd** | Key-value store that holds the **entire cluster state** (the "database" of K8s). |
| **kube-scheduler** | Watches for new Pods and decides **which worker node** they run on (based on resources, rules). |
| **kube-controller-manager** | Runs controllers that watch the cluster and push it toward the desired state (e.g. "3 replicas wanted, 2 running → start 1"). |
| **cloud-controller-manager** | Cloud-specific part: talks to AWS/Azure/GCP to create load balancers, volumes, etc. |

---

## 9. Important Terms & Concepts

| Term | One-line definition |
| ---- | ------------------- |
| **Cluster** | Set of node machines running containerized apps (worker nodes) or controlling them (master node). |
| **Node** | A physical or virtual machine with a certain CPU/memory. Hosts one or more Pods; communicates with the cluster. |
| **Master Node** | Cluster **Control Plane**, manages Pods across worker nodes. |
| **Worker Node** | Hosts Pods, runs app containers (+ resources). |
| **Pod** | Holds the actual running app containers + their required resources (e.g. volumes). Smallest deployable unit. |
| **Container** | Normal (Docker) container. |
| **Service** | Logical set of Pods with a **stable, unique, Pod-independent IP/DNS** — how you expose Pods to other Pods or the internet. |
| **Deployment** | Describes desired state for Pods (image, replicas); handles rolling updates & rollbacks. |
| **ReplicaSet** | Ensures the specified number of Pod copies is running (created by a Deployment). |
| **Namespace** | Virtual cluster inside a cluster to separate teams / environments. |
| **kubectl** | CLI tool to talk to the API server (`kubectl get pods`, `kubectl apply -f app.yaml`). |
| **Desired state** | What you declared in YAML. Kubernetes continuously reconciles actual state toward it. |

> 📖 Full glossary of 120+ terms with examples: [Key Kubernetes Terminology](key-terminology.md)

---

## 10. Kubernetes Core Concepts – Self-check

1. **Does Kubernetes create your servers/VMs?**
   <details><summary>Answer</summary>No. You or a managed service (EKS/AKS/GKE) provide the infrastructure; K8s manages Pods on it.</details>
2. **What is the smallest unit Kubernetes manages?**
   <details><summary>Answer</summary>The Pod (which wraps one or more containers).</details>
3. **Which component decides on which node a new Pod runs?**
   <details><summary>Answer</summary>kube-scheduler (on the Master Node).</details>
4. **Which component on the worker node talks to the master and keeps Pods running?**
   <details><summary>Answer</summary>kubelet.</details>
5. **Where is the cluster state stored?**
   <details><summary>Answer</summary>etcd.</details>
6. **Why do we need a Service if we already have Pods?**
   <details><summary>Answer</summary>Pod IPs change when Pods are replaced; a Service gives a stable address and load-balances across Pods.</details>
7. **Main benefit of Kubernetes over AWS ECS-style tools?**
   <details><summary>Answer</summary>Standard, portable config — no vendor lock-in.</details>

---

## 11. Resources

- Official docs – Concepts: https://kubernetes.io/docs/concepts/
- Cluster architecture: https://kubernetes.io/docs/concepts/architecture/
- Components overview: https://kubernetes.io/docs/concepts/overview/components/
- Interactive tutorial: https://kubernetes.io/docs/tutorials/kubernetes-basics/
- Minikube (local cluster): https://minikube.sigs.k8s.io/docs/start/
- kubectl cheat sheet: https://kubernetes.io/docs/reference/kubectl/quick-reference/
