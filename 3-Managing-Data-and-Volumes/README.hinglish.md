# Managing Data & Volumes with Kubernetes

**Contents**

1. [Introduction](#1-introduction)
2. [Starting Project & What We Know Already](#2-starting-project--what-we-know-already)
3. [Kubernetes & Volumes – More Than Docker Volumes](#3-kubernetes--volumes--more-than-docker-volumes)
4. [Kubernetes Volumes: Theory & Docker Comparison](#4-kubernetes-volumes-theory--docker-comparison)
5. [Creating a New Deployment & Service](#5-creating-a-new-deployment--service)
6. [Getting Started with Kubernetes Volumes](#6-getting-started-with-kubernetes-volumes)
7. [A First Volume: the "emptyDir" Type](#7-a-first-volume-the-emptydir-type)
8. [A Second Volume: the "hostPath" Type](#8-a-second-volume-the-hostpath-type)
9. [Understanding the "CSI" Volume Type](#9-understanding-the-csi-volume-type)
10. [From Volumes to Persistent Volumes](#10-from-volumes-to-persistent-volumes)
11. [Defining a Persistent Volume](#11-defining-a-persistent-volume)
12. [Creating a Persistent Volume Claim](#12-creating-a-persistent-volume-claim)
13. [Using a Claim in a Pod](#13-using-a-claim-in-a-pod)
14. [Volumes vs Persistent Volumes](#14-volumes-vs-persistent-volumes)
15. [Using Environment Variables](#15-using-environment-variables)
16. [Environment Variables & ConfigMaps](#16-environment-variables--configmaps)
17. [Summary](#17-summary)
18. [Resources](#18-resources)

---

## 1. Introduction

Containers **by default stateless** hote hain: jab container restart hota hai to uske andar likha hua data chala jata hai.
Yeh notes batate hain ki Kubernetes mein data (**state**) kaise rakhein: Volumes, Persistent Volumes, aur config ko Environment Variables & ConfigMaps ke through kaise pass karein.

**Hum ise kyun padhte hain:** real apps mein state hoti hai – uploaded files, logs, DB data. Agar Pod crash ho ya scale ho, to users ka data nahi jana chahiye.

---

## 2. Starting Project & What We Know Already

- Demo app: ek chhoti Node.js "story" API jo ek file (`story/text.txt`) mein text likhti hai — `GET /story`, `POST /story`.
- Docker ke saath humein pehle se pata hai: **volumes** (named/anonymous) aur **bind mounts** data ko container ke bahar rakhte hain.
- Docker Compose mein volume `docker-compose.yaml` mein declare hota hai. K8s mein hum use **Pod spec** mein declare karte hain.

Data ke types:

| Type | Example | Kahan rakhein |
| ---- | ------- | ------------- |
| User-generated / app data | Uploads, DB rows | Database / persistent volume |
| Temporary app data | Cache, chalte hue user input | Memory / temp files |
| Container-specific | Logs, ek container ki files | Volume |

---

## 3. Kubernetes & Volumes – More Than Docker Volumes

K8s containers mein volumes mount kar sakta hai. Bas Pod template mein thoda config add karna hota hai:
- Bahut saare **volume types / drivers** supported hain: local (node par), cloud (AWS EBS, EFS, Azure Disk/File, GCE disk), NFS, CSI…
- By default **volume ki lifetime = Pod ki lifetime**: yeh container restarts mein bach jata hai, lekin jab **Pod** hata diya jata hai tab remove ho jata hai.

---

## 4. Kubernetes Volumes: Theory & Docker Comparison

| Kubernetes Volumes | Docker Volumes |
| ------------------ | -------------- |
| Bahut saare drivers & types | Basically koi driver/type support nahi |
| Zaroori nahi ki persistent ho (type par depend karta hai) | Manually clear karne tak persist rehta hai |
| **Container** restarts & removals mein bach jata hai | Container restarts & removals mein bach jata hai |

---

## 5. Creating a New Deployment & Service

```yaml
# service.yaml
apiVersion: v1
kind: Service
metadata:
  name: story-service
spec:
  selector:
    app: story
  type: LoadBalancer
  ports:
    - protocol: TCP
      port: 80
      targetPort: 3000
---
# deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: story-deployment
spec:
  replicas: 1
  selector:
    matchLabels:
      app: story
  template:
    metadata:
      labels:
        app: story
    spec:
      containers:
        - name: story
          image: <dockerhub-user>/kub-data-demo
```

```powershell
kubectl apply -f service.yaml -f deployment.yaml
```

```powershell
minikube service story-service
```

Problem: agar container crash/restart ho gaya → story file **lost** ho jati hai.

---

## 6. Getting Started with Kubernetes Volumes

**Pod spec** mein do steps:
1. `spec.volumes` – volume define karo (name + type).
2. `containers[].volumeMounts` – use container ke andar kisi path par mount karo.

Types ki poori list: https://kubernetes.io/docs/concepts/storage/volumes/#volume-types

---

## 7. A First Volume: the "emptyDir" Type

`emptyDir` = ek khali directory jo **Pod** start hone par banti hai; Pod jitni der chalta hai utni der rehti hai.

```yaml
    spec:
      containers:
        - name: story
          image: <dockerhub-user>/kub-data-demo:1
          volumeMounts:
            - mountPath: /app/story   # path inside container
              name: story-volume
      volumes:
        - name: story-volume
          emptyDir: {}
```

- ✅ **Container** restarts mein bach jata hai.
- ❌ Pod delete hone par chala jata hai.
- ❌ **replicas > 1** hone par har Pod ka **apna** emptyDir hota hai → data share nahi hota.

---

## 8. A Second Volume: the "hostPath" Type

`hostPath` = **node (host machine)** par ek folder, jo us node ke saare Pods share karte hain (Docker bind mount ki tarah).

```yaml
      volumes:
        - name: story-volume
          hostPath:
            path: /data                 # path on the node
            type: DirectoryOrCreate
```

- ✅ **Same node** ke multiple Pods data share karte hain.
- ✅ Pod delete hone par bhi bacha rehta hai (data node par hai).
- ❌ **Doosre nodes** ke Pods ise nahi dekh pate → sirf single-node clusters (Minikube) ya node-level files ke liye accha hai.

---

## 9. Understanding the "CSI" Volume Type

**CSI = Container Storage Interface** – ek standard plugin interface jisse koi bhi storage vendor K8s ke liye driver likh sakta hai.
- Har cloud service ke liye K8s built-in type ship karne ke bajaye, vendors **CSI drivers** ship karte hain (jaise **AWS EFS CSI driver**, EBS CSI driver, Azure File CSI).
- Bahut flexible – EKS deployment mein AWS EFS ke saath use hoga.

---

## 10. From Volumes to Persistent Volumes

Normal volumes ki problem: yeh **Pod- aur node-dependent** hote hain. Jab Pod hata diya jata hai / doosre node par reschedule hota hai, to data chala ja sakta hai.

**Persistent Volumes (PV)** isse solve karte hain:
- PV ek **standalone cluster resource** hai, Pods & nodes se independent.
- **Ek baar** define karo, bahut saare Pods use karein.
- Pods storage ko **Persistent Volume Claim (PVC)** ke through request karte hain.

```
          Cluster
  ┌───────────────────────────────┐
  │ Node1: Pod ─ PVC ─┐           │
  │ Node2: Pod ─ PVC ─┼──► PV ──► Storage (EBS / EFS / disk…)
  └───────────────────┘           │
```

---

## 11. Defining a Persistent Volume

```yaml
# host-pv.yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: host-pv
spec:
  capacity:
    storage: 1Gi
  volumeMode: Filesystem        # or Block
  storageClassName: standard
  accessModes:
    - ReadWriteOnce            # mounted read-write by ONE node
    # ReadOnlyMany             # read-only by many nodes
    # ReadWriteMany            # read-write by many nodes
  hostPath:
    path: /data
    type: DirectoryOrCreate
```

(`hostPath` PV sirf single-node clusters par kaam karta hai – Minikube ke liye theek hai; cloud mein EBS/EFS/CSI use karo.)

---

## 12. Creating a Persistent Volume Claim

```yaml
# host-pvc.yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: host-pvc
spec:
  volumeName: host-pv          # claim a specific PV (static provisioning)
  storageClassName: standard
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 1Gi
```

---

## 13. Using a Claim in a Pod

```yaml
      volumes:
        - name: story-volume
          persistentVolumeClaim:
            claimName: host-pvc
```

**StorageClass** – K8s ko batata hai ki storage kaise provision karna hai. Minikube mein ek default hota hai jiska naam `standard` hai:

```powershell
kubectl get sc
```

```powershell
kubectl apply -f host-pv.yaml -f host-pvc.yaml -f deployment.yaml
```

```powershell
kubectl get pv
```

```powershell
kubectl get pvc
```

Ab data Pod delete hone par bhi bacha rehta hai aur Pod ke lifecycle se independent hai.

---

## 14. Volumes vs Persistent Volumes

| Volume | Persistent Volume |
| ------ | ----------------- |
| Pod spec ke **andar** define hota hai | **Standalone** resource, Pod se tied nahi |
| Lifetime Pod se tied hai (type par depend karta hai) | Pod / Deployment delete hone par bhi bacha rehta hai |
| Har Pod mein config repeat karna padta hai; bade scale par manage karna mushkil | Ek baar define hota hai, admins provide karte hain, devs bas **claim** karte hain |
| Temporary/Pod ke andar shared data ke liye accha | Real persistent data ke liye accha |

---

## 15. Using Environment Variables

```yaml
      containers:
        - name: story
          image: <dockerhub-user>/kub-data-demo:2
          env:
            - name: STORY_FOLDER
              value: 'story'
```

App ise aise read karta hai: `process.env.STORY_FOLDER`.

---

## 16. Environment Variables & ConfigMaps

**ConfigMap** key/value config ko Deployment se **alag** store karta hai, taaki use reuse kiya ja sake.

```yaml
# environment.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: data-store-env
data:
  folder: 'story'
  # key: value
```

```yaml
          env:
            - name: STORY_FOLDER
              valueFrom:
                configMapKeyRef:
                  name: data-store-env
                  key: folder
```

```powershell
kubectl apply -f environment.yaml
```

> Sensitive values (passwords, keys) ke liye ConfigMap ki jagah **Secret** use karo.

---

## 17. Summary

- Containers stateless hote hain → data rakhne ke liye **volumes** use karo.
- `emptyDir` (Pod lifetime), `hostPath` (node folder), `csi` (vendor drivers) – sab **Pod-bound** volumes hain.
- **PersistentVolume** = cluster-wide storage resource; **PVC** = Pod ki us par request; **StorageClass** = storage kaise provision hota hai.
- Config `env` ke through, aur **ConfigMap** se reusable (sensitive data ke liye **Secret**).

---

## 18. Resources

- Volumes: https://kubernetes.io/docs/concepts/storage/volumes/
- Persistent Volumes: https://kubernetes.io/docs/concepts/storage/persistent-volumes/
- Storage Classes: https://kubernetes.io/docs/concepts/storage/storage-classes/
- ConfigMaps: https://kubernetes.io/docs/concepts/configuration/configmap/
- Secrets: https://kubernetes.io/docs/concepts/configuration/secret/
