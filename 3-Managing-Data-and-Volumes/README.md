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

Containers are **stateless by default**: when a container restarts, data written inside it is gone.
These notes cover how to keep data (**state**) in Kubernetes: Volumes, Persistent Volumes, and how to pass config via Environment Variables & ConfigMaps.

**Why we study it:** real apps have state – uploaded files, logs, DB data. If a Pod crashes or scales, users must not lose data.

---

## 2. Starting Project & What We Know Already

- Demo app: a small Node.js "story" API that writes text to a file (`story/text.txt`) — `GET /story`, `POST /story`.
- With Docker we already know: **volumes** (named/anonymous) and **bind mounts** keep data outside the container.
- With Docker Compose the volume is declared in `docker-compose.yaml`. In K8s we declare it in the **Pod spec**.

Types of data:

| Type | Example | Where to keep |
| ---- | ------- | ------------- |
| User-generated / app data | Uploads, DB rows | Database / persistent volume |
| Temporary app data | Cache, user input in progress | Memory / temp files |
| Container-specific | Logs, files of one container | Volume |

---

## 3. Kubernetes & Volumes – More Than Docker Volumes

K8s can mount volumes into containers. It is just a matter of adding config to the Pod template:
- Many **volume types / drivers** are supported: local (on the node), cloud (AWS EBS, EFS, Azure Disk/File, GCE disk), NFS, CSI…
- By default **a volume's lifetime = Pod's lifetime**: it survives container restarts, but is removed when the **Pod** is removed.

---

## 4. Kubernetes Volumes: Theory & Docker Comparison

| Kubernetes Volumes | Docker Volumes |
| ------------------ | -------------- |
| Many drivers & types | Basically no driver/type support |
| Not necessarily persistent (depends on type) | Persist until manually cleared |
| Survive **container** restarts & removals | Survive container restarts & removals |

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

Problem: if the container crashes/restarts → the story file is **lost**.

---

## 6. Getting Started with Kubernetes Volumes

Two steps in the **Pod spec**:
1. `spec.volumes` – define the volume (name + type).
2. `containers[].volumeMounts` – mount it at a path inside the container.

Full list of types: https://kubernetes.io/docs/concepts/storage/volumes/#volume-types

---

## 7. A First Volume: the "emptyDir" Type

`emptyDir` = empty directory created when the **Pod** starts; lives as long as the Pod.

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

- ✅ Survives **container** restarts.
- ❌ Lost when the Pod is deleted.
- ❌ With **replicas > 1** each Pod has its **own** emptyDir → data not shared.

---

## 8. A Second Volume: the "hostPath" Type

`hostPath` = folder on the **node (host machine)**, shared by all Pods on that node (like a Docker bind mount).

```yaml
      volumes:
        - name: story-volume
          hostPath:
            path: /data                 # path on the node
            type: DirectoryOrCreate
```

- ✅ Multiple Pods on the **same node** share data.
- ✅ Survives Pod deletion (data is on the node).
- ❌ Pods on **other nodes** don't see it → only good on single-node clusters (Minikube) or for node-level files.

---

## 9. Understanding the "CSI" Volume Type

**CSI = Container Storage Interface** – a standard plugin interface so any storage vendor can write a driver for K8s.
- Instead of K8s shipping a built-in type for every cloud service, vendors ship **CSI drivers** (e.g. **AWS EFS CSI driver**, EBS CSI driver, Azure File CSI).
- Very flexible – used later with AWS EFS on EKS.

---

## 10. From Volumes to Persistent Volumes

Problem with normal volumes: they are **Pod- and node-dependent**. When the Pod is removed / rescheduled to another node, data may be gone.

**Persistent Volumes (PV)** solve this:
- PV is a **standalone cluster resource**, independent of Pods & nodes.
- Defined **once**, used by many Pods.
- Pods request storage via a **Persistent Volume Claim (PVC)**.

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

(`hostPath` PV only works on single-node clusters – fine for Minikube; in cloud use EBS/EFS/CSI.)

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

**StorageClass** – tells K8s how to provision storage. Minikube has a default one called `standard`:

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

Now data survives Pod deletion and is independent of the Pod lifecycle.

---

## 14. Volumes vs Persistent Volumes

| Volume | Persistent Volume |
| ------ | ----------------- |
| Defined **inside** the Pod spec | **Standalone** resource, not tied to a Pod |
| Lifetime tied to the Pod (depends on type) | Survives Pod / Deployment deletion |
| Repeated config in every Pod; hard to manage at scale | Defined once, admins provide, devs just **claim** |
| Good for temporary/shared-within-Pod data | Good for real persistent data |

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

App reads it: `process.env.STORY_FOLDER`.

---

## 16. Environment Variables & ConfigMaps

A **ConfigMap** stores key/value config **separately** from the Deployment, so it can be reused.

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

> For sensitive values (passwords, keys) use a **Secret** instead of a ConfigMap.

---

## 17. Summary

- Containers are stateless → use **volumes** to keep data.
- `emptyDir` (Pod lifetime), `hostPath` (node folder), `csi` (vendor drivers) – all **Pod-bound** volumes.
- **PersistentVolume** = cluster-wide storage resource; **PVC** = Pod's request for it; **StorageClass** = how storage is provisioned.
- Config via `env`, reusable via **ConfigMap** (and **Secret** for sensitive data).

---

## 18. Resources

- Volumes: https://kubernetes.io/docs/concepts/storage/volumes/
- Persistent Volumes: https://kubernetes.io/docs/concepts/storage/persistent-volumes/
- Storage Classes: https://kubernetes.io/docs/concepts/storage/storage-classes/
- ConfigMaps: https://kubernetes.io/docs/concepts/configuration/configmap/
- Secrets: https://kubernetes.io/docs/concepts/configuration/secret/
