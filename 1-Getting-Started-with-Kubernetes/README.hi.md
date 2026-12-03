# Getting Started with Kubernetes

**विषय-सूची**

1. [परिचय](#1-परिचय)
2. [Manual Deployment की और समस्याएँ](#2-manual-deployment-की-और-समस्याएँ)
3. [Kubernetes क्यों? (हम इसे क्यों पढ़ते हैं)](#3-kubernetes-क्यों-हम-इसे-क्यों-पढ़ते-हैं)
4. [Kubernetes असल में क्या है?](#4-kubernetes-असल-में-क्या-है)
5. [Kubernetes: Architecture और Core Concepts](#5-kubernetes-architecture-और-core-concepts)
6. [Kubernetes आपकी Infrastructure को manage नहीं करेगा!](#6-kubernetes-आपकी-infrastructure-को-manage-नहीं-करेगा)
7. [Worker Nodes पर एक करीबी नज़र](#7-worker-nodes-पर-एक-करीबी-नज़र)
8. [Master Node (Control Plane) पर एक करीबी नज़र](#8-master-node-control-plane-पर-एक-करीबी-नज़र)
9. [ज़रूरी Terms और Concepts](#9-ज़रूरी-terms-और-concepts)
10. [Kubernetes Core Concepts – Self-check](#10-kubernetes-core-concepts--self-check)
11. [Resources](#11-resources)

---

## 1. परिचय

अब तक हमने apps को **Docker** से containerize किया है और `docker run` / `docker compose` से चलाया है।
यह सब **एक मशीन** पर काम करता है। असली production systems में **कई मशीनों पर बहुत सारे containers** चलते हैं, और कुछ fail हो जाए तब भी उन्हें चालू रहना पड़ता है।

ये notes इन सवालों के जवाब देते हैं:
- जब हम containers को हाथ से (manually) deploy करते हैं तो क्या-क्या गलत हो सकता है?
- Kubernetes क्या है और यह कौन-सी समस्या हल करता है?
- Kubernetes cluster कैसे बना होता है (architecture)?
- YAML लिखने से पहले कौन-से शब्द (Pod, Node, Cluster, Service…) हमें पता होने चाहिए।

---

## 2. Manual Deployment की और समस्याएँ

सोचिए आप कुछ servers (जैसे AWS EC2) पर SSH करके और `docker run` चलाकर खुद containers deploy कर रहे हैं।

| समस्या | क्या होता है |
| ------- | ------------ |
| **Containers crash हो जाते हैं / down हो जाते हैं** | कोई उन्हें अपने-आप restart नहीं करता। आपको खुद notice करके हाथ से ठीक करना पड़ता है। |
| **Traffic बढ़ जाता है (spikes)** | आपको ज़्यादा container instances चाहिए। उन्हें manually जोड़ना धीमा है और उसमें गलती होने की संभावना ज़्यादा है। |
| **Traffic कम हो जाता है** | अतिरिक्त containers चलते रहते हैं और पैसे खर्च करते हैं। |
| **असमान load** | आने वाला traffic instances में बराबर नहीं बँटता, जब तक आप खुद load balancer set up न करें। |
| **Server (host) मर जाता है** | उस पर मौजूद containers चले जाते हैं; आपको उन्हें कहीं और दोबारा बनाना पड़ता है। |
| **Updates / rollbacks** | नए image version को बिना downtime के roll out करना एक manual और जोखिम भरी प्रक्रिया है। |
| **कई servers, कई containers** | यह track करना मुश्किल है कि क्या कहाँ चल रहा है, और मशीनों के बीच configuration अलग-अलग हो जाता है (drift)। |

> **AWS ECS** जैसी cloud services इनमें से कुछ समस्याएँ हल करती हैं, लेकिन आप **उस provider के config format और tooling में बँध (lock) जाते हैं**।

---

## 3. Kubernetes क्यों? (हम इसे क्यों पढ़ते हैं)

Kubernetes ऊपर की समस्याओं को एक **standard, provider-independent** तरीके से हल करता है:

1. **Self-healing** – crash हुए containers अपने-आप restart / replace हो जाते हैं।
2. **Auto-scaling** – load के हिसाब से container instances बढ़ाएँ या घटाएँ।
3. **Load balancing** – traffic सभी healthy instances में बाँट दिया जाता है।
4. **Rolling updates & rollbacks** – नए versions zero downtime के साथ ship करें, कुछ टूट जाए तो rollback कर दें।
5. **Declarative config** – आप YAML में *desired state* बताते हैं; Kubernetes वास्तविकता को उससे मिलाकर रखता है।
6. **Portable / no vendor lock-in** – वही config AWS (EKS), Azure (AKS), GCP (GKE), on-prem, या आपके laptop (Minikube, kind) पर काम करता है।
7. **Industry standard** – यह *the* container orchestration tool है। ज़्यादातर DevOps / Cloud / SRE / Backend नौकरियों में इसकी उम्मीद की जाती है।

**DevOps career के लिए यह क्यों मायने रखता है:** CI/CD pipelines, GitOps (Argo CD), Helm, service meshes, monitoring (Prometheus) — लगभग सभी आधुनिक tools Kubernetes के आसपास बने हैं।

---

## 4. Kubernetes असल में क्या है?

> **Kubernetes (K8s)** एक open-source system है जो **containerized applications की deployment, scaling और management को automate** करता है।

- इसे Google ने बनाया (उसके internal system *Borg* पर आधारित), और अब इसे **CNCF** maintain करता है।
- "K8s" = K + 8 अक्षर + s।
- यह एक **container orchestrator** है — यह images build नहीं करता, वह काम Docker (या कोई और tool) करता है।

Kubernetes क्या **नहीं** है:
- ❌ यह cloud provider नहीं है (यह clouds *पर* चलता है)।
- ❌ यह कोई एक tool या service नहीं है जिसे आप खरीदते हैं — यह concepts और components का एक संग्रह है।
- ❌ यह Docker images का विकल्प नहीं है — यह images से बने containers को *चलाता* है।

इसे ऐसे समझिए: **कई मशीनों के लिए Docker Compose**, साथ में self-healing और scaling।

आप एक config (desired state) लिखते हैं → Kubernetes उसे होने देता है और ऐसे ही बनाए रखता है:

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

## 5. Kubernetes: Architecture और Core Concepts

एक Kubernetes setup को **Cluster** कहते हैं। एक cluster = **एक Master Node (Control Plane)** + **एक या अधिक Worker Nodes**।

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

| Concept | मतलब |
| ------- | ------- |
| **Cluster** | Kubernetes द्वारा manage की जाने वाली सभी मशीनों (nodes) का पूरा समूह। |
| **Node** | एक मशीन (physical या VM)। या तो Master होती है या Worker। |
| **Master Node / Control Plane** | "दिमाग" (brain): तय करता है कि क्या कहाँ चलेगा, workers को देखता और control करता है। |
| **Worker Node** | आपके app containers को Pods के अंदर चलाती है। |
| **Pod** | K8s की सबसे छोटी इकाई; एक (या अधिक) containers + shared volumes/network को wrap करता है। |
| **Container** | आपका Docker container, जो Pod के अंदर चल रहा होता है। |
| **Proxy / Config** | Network rules जो Pods को आपस में और बाहरी दुनिया से बात करने देते हैं। |

**Flow:** आप desired state भेजते हैं → API Server उसे etcd में save करता है → Scheduler एक worker node चुनता है → उस node का kubelet Pod start करता है → controllers देखते रहते हैं और कोई भी drift ठीक करते हैं।

---

## 6. Kubernetes आपकी Infrastructure को manage नहीं करेगा!

ज़रूरी सोच: **Kubernetes आपके Pods/containers को manage करता है, आपकी मशीनों को नहीं।**

| **आपको (या आपके cloud provider को) करना होगा** | **Kubernetes करता है** |
| ---------------------------------------- | ------------------- |
| Cluster और node instances (servers / VMs) बनाना | Pods create, start, stop करना |
| Nodes पर API server, kubelet और बाकी K8s software install करना | Pods को monitor करना, fail हुए Pods को restart / replace करना |
| बाकी resources बनाना: load balancers, file systems, networking | Pods को scale up/down करना |
| Security, मशीनों के OS updates | आपके दिए हुए resources इस्तेमाल करके desired state तक पहुँचना |

**Managed services** (AWS **EKS**, Azure **AKS**, Google **GKE**) या **kops / kubeadm / eksctl** जैसे tools infrastructure वाला हिस्सा आपके लिए संभाल लेते हैं।
Locally हम 1-node cluster पाने के लिए **Minikube** (या kind / Docker Desktop) इस्तेमाल करते हैं।

---

## 7. Worker Nodes पर एक करीबी नज़र

एक **Worker Node** = एक मशीन/VM (जैसे EC2 instance) जो Master Node द्वारा manage होती है। यह Pods को host करती है।

हर worker node पर चलने वाले components:

| Component | भूमिका (Role) |
| --------- | ---- |
| **Container runtime** (Docker / containerd / CRI-O) | Containers को असल में चलाता है। |
| **kubelet** | Agent जो Master से बात करता है; सुनिश्चित करता है कि इस node को assign किए गए Pods चल रहे हैं और healthy हैं। |
| **kube-proxy** | Network rules manage करता है ताकि Pods traffic receive कर सकें (दूसरे Pods से और बाहरी दुनिया से)। |
| **Pods** | हर node पर एक या अधिक; हर Pod में एक या अधिक containers + resources (volumes) होते हैं। |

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

- एक ही node पर अलग-अलग Pods अलग apps चला सकते हैं, या एक ही app की कई copies।
- Pods **ephemeral** होते हैं — इन्हें कभी भी kill करके replace किया जा सकता है (नया IP मिलेगा!)।

---

## 8. Master Node (Control Plane) पर एक करीबी नज़र

Master Node **Control Plane** चलाती है: वे services जो पूरे cluster को manage करती हैं। (बड़े clusters में high availability के लिए control plane कई मशीनों पर फैलाया जा सकता है।)

| Component | भूमिका (Role) |
| --------- | ---- |
| **kube-apiserver** | सामने का दरवाज़ा (front door)। हर request (`kubectl`, kubelets, controllers से) इसी से होकर गुज़रती है। |
| **etcd** | Key-value store जो **पूरा cluster state** रखता है (K8s का "database")। |
| **kube-scheduler** | नए Pods को देखता है और तय करता है कि वे **किस worker node** पर चलेंगे (resources, rules के आधार पर)। |
| **kube-controller-manager** | Controllers चलाता है जो cluster को देखते हैं और उसे desired state की ओर धकेलते हैं (जैसे "3 replicas चाहिए, 2 चल रहे हैं → 1 और start करो")। |
| **cloud-controller-manager** | Cloud-specific हिस्सा: AWS/Azure/GCP से बात करके load balancers, volumes, आदि बनाता है। |

---

## 9. ज़रूरी Terms और Concepts

| Term | एक-पंक्ति परिभाषा |
| ---- | ------------------- |
| **Cluster** | Node मशीनों का समूह जो containerized apps चलाती हैं (worker nodes) या उन्हें control करती हैं (master node)। |
| **Node** | एक physical या virtual मशीन जिसमें निश्चित CPU/memory होती है। एक या अधिक Pods host करती है; cluster से communicate करती है। |
| **Master Node** | Cluster का **Control Plane**, worker nodes पर Pods को manage करता है। |
| **Worker Node** | Pods host करती है, app containers (+ resources) चलाती है। |
| **Pod** | असल में चल रहे app containers + उनके ज़रूरी resources (जैसे volumes) रखता है। सबसे छोटी deployable इकाई। |
| **Container** | सामान्य (Docker) container। |
| **Service** | Pods का logical समूह जिसका **stable, unique, Pod-independent IP/DNS** होता है — इसी से आप Pods को दूसरे Pods या internet के सामने expose करते हैं। |
| **Deployment** | Pods की desired state बताता है (image, replicas); rolling updates और rollbacks संभालता है। |
| **ReplicaSet** | सुनिश्चित करता है कि Pod copies की निर्दिष्ट संख्या चल रही है (Deployment द्वारा बनाया जाता है)। |
| **Namespace** | Cluster के अंदर virtual cluster, teams / environments को अलग करने के लिए। |
| **kubectl** | API server से बात करने वाला CLI tool (`kubectl get pods`, `kubectl apply -f app.yaml`)। |
| **Desired state** | जो आपने YAML में declare किया। Kubernetes actual state को लगातार उसकी ओर reconcile करता रहता है। |

> 📖 120+ terms की पूरी glossary, examples के साथ: [Key Kubernetes Terminology](key-terminology.md)

---

## 10. Kubernetes Core Concepts – Self-check

1. **क्या Kubernetes आपके servers/VMs बनाता है?**
   <details><summary>Answer</summary>नहीं। Infrastructure आप या कोई managed service (EKS/AKS/GKE) देती है; K8s उस पर Pods manage करता है।</details>
2. **Kubernetes जिस सबसे छोटी इकाई को manage करता है वह क्या है?**
   <details><summary>Answer</summary>Pod (जो एक या अधिक containers को wrap करता है)।</details>
3. **कौन-सा component तय करता है कि नया Pod किस node पर चलेगा?**
   <details><summary>Answer</summary>kube-scheduler (Master Node पर)।</details>
4. **Worker node का कौन-सा component master से बात करता है और Pods को चालू रखता है?**
   <details><summary>Answer</summary>kubelet।</details>
5. **Cluster state कहाँ store होता है?**
   <details><summary>Answer</summary>etcd।</details>
6. **जब Pods पहले से हैं तो Service की ज़रूरत क्यों पड़ती है?**
   <details><summary>Answer</summary>Pods के replace होने पर उनके IP बदल जाते हैं; Service एक stable address देती है और Pods के बीच load-balance करती है।</details>
7. **AWS ECS-style tools के मुकाबले Kubernetes का मुख्य फ़ायदा क्या है?**
   <details><summary>Answer</summary>Standard, portable config — कोई vendor lock-in नहीं।</details>

---

## 11. Resources

- Official docs – Concepts: https://kubernetes.io/docs/concepts/
- Cluster architecture: https://kubernetes.io/docs/concepts/architecture/
- Components overview: https://kubernetes.io/docs/concepts/overview/components/
- Interactive tutorial: https://kubernetes.io/docs/tutorials/kubernetes-basics/
- Minikube (local cluster): https://minikube.sigs.k8s.io/docs/start/
- kubectl cheat sheet: https://kubernetes.io/docs/reference/kubectl/quick-reference/
