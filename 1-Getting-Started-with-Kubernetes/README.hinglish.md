# Getting Started with Kubernetes

**Contents**

1. [Introduction](#1-introduction)
2. [More Problems with Manual Deployment (Manual Deployment ki aur Problems)](#2-more-problems-with-manual-deployment-manual-deployment-ki-aur-problems)
3. [Why Kubernetes? (Hum ise kyun padhte hain)](#3-why-kubernetes-hum-ise-kyun-padhte-hain)
4. [What Is Kubernetes Exactly? (Kubernetes exactly hai kya?)](#4-what-is-kubernetes-exactly-kubernetes-exactly-hai-kya)
5. [Kubernetes: Architecture & Core Concepts](#5-kubernetes-architecture--core-concepts)
6. [Kubernetes will NOT manage your Infrastructure!](#6-kubernetes-will-not-manage-your-infrastructure)
7. [A Closer Look at the Worker Nodes](#7-a-closer-look-at-the-worker-nodes)
8. [A Closer Look at the Master Node (Control Plane)](#8-a-closer-look-at-the-master-node-control-plane)
9. [Important Terms & Concepts](#9-important-terms--concepts)
10. [Kubernetes Core Concepts – Self-check](#10-kubernetes-core-concepts--self-check)
11. [Resources](#11-resources)

---

## 1. Introduction

Ab tak humne apps ko **Docker** se containerize kiya hai aur `docker run` / `docker compose` se run kiya hai.
Yeh sab **ek machine** par kaam karta hai. Real production systems mein **bahut saare containers, bahut saari machines par** chalte hain, aur kuch fail ho jaye tab bhi unhe up rehna padta hai.

Yeh notes in sawalon ke jawab dete hain:
- Jab hum containers ko haath se (manually) deploy karte hain to kya-kya galat ho sakta hai?
- Kubernetes kya hai aur yeh kaun si problem solve karta hai?
- Kubernetes cluster kaise bana hota hai (architecture)?
- YAML likhne se pehle kaun-se words (Pod, Node, Cluster, Service…) humein pata hone chahiye.

---

## 2. More Problems with Manual Deployment (Manual Deployment ki aur Problems)

Socho aap kuch servers (jaise AWS EC2) par SSH karke `docker run` chala kar containers khud deploy kar rahe ho.

| Problem | Kya hota hai |
| ------- | ------------ |
| **Containers crash ho jate hain / down ho jate hain** | Koi unhe automatically restart nahi karta. Aapko khud notice karke haath se fix karna padta hai. |
| **Traffic spikes** | Aapko zyada container instances chahiye. Unhe manually add karna slow hai aur isme galti hone ke chances zyada hain. |
| **Traffic kam ho jata hai** | Extra containers chalte rehte hain aur paisa kharch karte hain. |
| **Uneven load** | Incoming traffic instances mein barabar nahi batta, jab tak aap khud load balancer set up na karo. |
| **Server (host) mar jata hai** | Uske upar ke containers chale jate hain; aapko unhe kahin aur dobara banana padta hai. |
| **Updates / rollbacks** | Naye image version ko bina downtime ke roll out karna ek manual aur risky process hai. |
| **Bahut saare servers, bahut saare containers** | Kya kahan chal raha hai yeh track karna mushkil hai, aur machines ke beech configuration alag-alag ho jata hai (drift). |

> **AWS ECS** jaisi cloud services isme se kuch problems solve karti hain, lekin aap us **provider ke config format aur tooling mein lock ho jate ho**.

---

## 3. Why Kubernetes? (Hum ise kyun padhte hain)

Kubernetes upar wali problems ko ek **standard, provider-independent** tarike se solve karta hai:

1. **Self-healing** – crash hue containers automatically restart / replace ho jate hain.
2. **Auto-scaling** – load ke hisaab se container instances badhao ya ghatao.
3. **Load balancing** – traffic saare healthy instances mein baant diya jata hai.
4. **Rolling updates & rollbacks** – naye versions zero downtime ke saath ship karo, kuch toot jaye to rollback kar do.
5. **Declarative config** – aap YAML mein *desired state* describe karte ho; Kubernetes reality ko usse match karke rakhta hai.
6. **Portable / no vendor lock-in** – wahi config AWS (EKS), Azure (AKS), GCP (GKE), on-prem, ya aapke laptop (Minikube, kind) par kaam karta hai.
7. **Industry standard** – yeh *the* container orchestration tool hai. Zyadatar DevOps / Cloud / SRE / Backend jobs mein isski expectation hoti hai.

**DevOps career ke liye yeh kyun important hai:** CI/CD pipelines, GitOps (Argo CD), Helm, service meshes, monitoring (Prometheus) — lagbhag saare modern tools Kubernetes ke around bane hain.

---

## 4. What Is Kubernetes Exactly? (Kubernetes exactly hai kya?)

> **Kubernetes (K8s)** ek open-source system hai jo **containerized applications ki deployment, scaling aur management ko automate** karta hai.

- Isse Google ne banaya (uske internal system *Borg* par based), aur ab yeh **CNCF** maintain karta hai.
- "K8s" = K + 8 letters + s.
- Yeh ek **container orchestrator** hai — yeh images build nahi karta, woh kaam Docker (ya koi aur tool) karta hai.

Kubernetes kya **NAHI** hai:
- ❌ Yeh cloud provider nahi hai (yeh clouds *par* chalta hai).
- ❌ Yeh koi single tool ya service nahi hai jo aap kharidte ho — yeh concepts & components ka ek collection hai.
- ❌ Yeh Docker images ka replacement nahi hai — yeh images se bane containers ko *run* karta hai.

Ise aise samjho: **multiple machines ke liye Docker Compose**, plus self-healing aur scaling.

Aap ek config (desired state) likhte ho → Kubernetes use hone deta hai aur aise hi banaye rakhta hai:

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

Kubernetes setup ko **Cluster** kehte hain. Ek cluster = **ek Master Node (Control Plane)** + **ek ya zyada Worker Nodes**.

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

| Concept | Matlab |
| ------- | ------- |
| **Cluster** | Kubernetes dwara manage ki jane wali saari machines (nodes) ka poora set. |
| **Node** | Ek machine (physical ya VM). Ya to Master hoti hai ya Worker. |
| **Master Node / Control Plane** | "Dimaag" (brain): decide karta hai ki kya kahan chalega, workers ko watch aur control karta hai. |
| **Worker Node** | Aapke app containers ko Pods ke andar run karti hai. |
| **Pod** | K8s ki sabse chhoti unit; ek (ya zyada) containers + shared volumes/network ko wrap karta hai. |
| **Container** | Aapka Docker container, jo Pod ke andar chal raha hota hai. |
| **Proxy / Config** | Network rules jo Pods ko aapas mein aur bahar ki duniya se baat karne dete hain. |

**Flow:** aap desired state bhejte ho → API Server use etcd mein save karta hai → Scheduler ek worker node chunta hai → us node ka kubelet Pod start karta hai → controllers dekhte rehte hain aur koi bhi drift fix karte hain.

---

## 6. Kubernetes will NOT manage your Infrastructure!

Important mindset: **Kubernetes aapke Pods/containers manage karta hai, aapki machines nahi.**

| **Aap (ya aapka cloud provider) ko karna hoga** | **Kubernetes karta hai** |
| ---------------------------------------- | ------------------- |
| Cluster aur node instances (servers / VMs) banana | Pods create, start, stop karna |
| Nodes par API server, kubelet aur baaki K8s software install karna | Pods monitor karna, fail hue Pods ko restart / replace karna |
| Baaki resources banana: load balancers, file systems, networking | Pods ko scale up/down karna |
| Security, machines ke OS updates | Aapke diye hue resources use karke desired state tak pahunchna |

**Managed services** (AWS **EKS**, Azure **AKS**, Google **GKE**) ya **kops / kubeadm / eksctl** jaise tools infrastructure wala hissa aapke liye sambhal lete hain.
Locally hum 1-node cluster paane ke liye **Minikube** (ya kind / Docker Desktop) use karte hain.

---

## 7. A Closer Look at the Worker Nodes

Ek **Worker Node** = ek machine/VM (jaise EC2 instance) jo Master Node dwara manage hoti hai. Yeh Pods ko host karti hai.

Har worker node par chalne wale components:

| Component | Role |
| --------- | ---- |
| **Container runtime** (Docker / containerd / CRI-O) | Containers ko actually run karta hai. |
| **kubelet** | Agent jo Master se baat karta hai; ensure karta hai ki is node ko assign kiye gaye Pods chal rahe hain aur healthy hain. |
| **kube-proxy** | Network rules manage karta hai taaki Pods traffic receive kar sakein (doosre Pods se aur bahar ki duniya se). |
| **Pods** | Har node par ek ya zyada; har Pod mein ek ya zyada containers + resources (volumes) hote hain. |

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

- Ek hi node par alag-alag Pods alag apps chala sakte hain, ya ek hi app ki multiple copies.
- Pods **ephemeral** hote hain — inhe kabhi bhi kill karke replace kiya ja sakta hai (naya IP milega!).

---

## 8. A Closer Look at the Master Node (Control Plane)

Master Node **Control Plane** run karti hai: woh services jo poore cluster ko manage karti hain. (Bade clusters mein high availability ke liye control plane kai machines par failaya ja sakta hai.)

| Component | Role |
| --------- | ---- |
| **kube-apiserver** | Front door. Har request (`kubectl`, kubelets, controllers se) isi se hokar guzarti hai. |
| **etcd** | Key-value store jo **poora cluster state** rakhta hai (K8s ka "database"). |
| **kube-scheduler** | Naye Pods ko watch karta hai aur decide karta hai ki woh **kaun-se worker node** par chalenge (resources, rules ke basis par). |
| **kube-controller-manager** | Controllers run karta hai jo cluster ko watch karte hain aur use desired state ki taraf push karte hain (jaise "3 replicas chahiye, 2 chal rahe hain → 1 aur start karo"). |
| **cloud-controller-manager** | Cloud-specific hissa: AWS/Azure/GCP se baat karke load balancers, volumes, etc. banata hai. |

---

## 9. Important Terms & Concepts

| Term | One-line definition |
| ---- | ------------------- |
| **Cluster** | Node machines ka set jo containerized apps chalati hain (worker nodes) ya unhe control karti hain (master node). |
| **Node** | Ek physical ya virtual machine jisme certain CPU/memory hoti hai. Ek ya zyada Pods host karti hai; cluster se communicate karti hai. |
| **Master Node** | Cluster ka **Control Plane**, worker nodes par Pods manage karta hai. |
| **Worker Node** | Pods host karti hai, app containers (+ resources) run karti hai. |
| **Pod** | Asli chalte hue app containers + unke required resources (jaise volumes) rakhta hai. Sabse chhoti deployable unit. |
| **Container** | Normal (Docker) container. |
| **Service** | Pods ka logical set jiska **stable, unique, Pod-independent IP/DNS** hota hai — isse aap Pods ko doosre Pods ya internet ke saamne expose karte ho. |
| **Deployment** | Pods ki desired state describe karta hai (image, replicas); rolling updates & rollbacks handle karta hai. |
| **ReplicaSet** | Ensure karta hai ki Pod copies ki specified sankhya chal rahi hai (Deployment dwara create hota hai). |
| **Namespace** | Cluster ke andar virtual cluster, teams / environments ko alag karne ke liye. |
| **kubectl** | API server se baat karne wala CLI tool (`kubectl get pods`, `kubectl apply -f app.yaml`). |
| **Desired state** | Jo aapne YAML mein declare kiya. Kubernetes actual state ko lagatar uske taraf reconcile karta rehta hai. |

> 📖 120+ terms ki poori glossary, examples ke saath: [Key Kubernetes Terminology](key-terminology.md)

---

## 10. Kubernetes Core Concepts – Self-check

1. **Kya Kubernetes aapke servers/VMs create karta hai?**
   <details><summary>Answer</summary>Nahi. Infrastructure aap ya koi managed service (EKS/AKS/GKE) provide karti hai; K8s us par Pods manage karta hai.</details>
2. **Kubernetes jo sabse chhoti unit manage karta hai woh kya hai?**
   <details><summary>Answer</summary>Pod (jo ek ya zyada containers ko wrap karta hai).</details>
3. **Kaun-sa component decide karta hai ki naya Pod kis node par chalega?**
   <details><summary>Answer</summary>kube-scheduler (Master Node par).</details>
4. **Worker node ka kaun-sa component master se baat karta hai aur Pods ko chalta rakhta hai?**
   <details><summary>Answer</summary>kubelet.</details>
5. **Cluster state kahan store hota hai?**
   <details><summary>Answer</summary>etcd.</details>
6. **Jab Pods pehle se hain to Service ki zarurat kyun padti hai?**
   <details><summary>Answer</summary>Pods replace hone par unke IP badal jate hain; Service ek stable address deti hai aur Pods ke beech load-balance karti hai.</details>
7. **AWS ECS-style tools ke mukable Kubernetes ka main benefit kya hai?**
   <details><summary>Answer</summary>Standard, portable config — koi vendor lock-in nahi.</details>

---

## 11. Resources

- Official docs – Concepts: https://kubernetes.io/docs/concepts/
- Cluster architecture: https://kubernetes.io/docs/concepts/architecture/
- Components overview: https://kubernetes.io/docs/concepts/overview/components/
- Interactive tutorial: https://kubernetes.io/docs/tutorials/kubernetes-basics/
- Minikube (local cluster): https://minikube.sigs.k8s.io/docs/start/
- kubectl cheat sheet: https://kubernetes.io/docs/reference/kubectl/quick-reference/
