# Managing Data & Volumes with Kubernetes

**विषय-सूची**

1. [परिचय](#1-परिचय)
2. [Starting Project और हम पहले से क्या जानते हैं](#2-starting-project-और-हम-पहले-से-क्या-जानते-हैं)
3. [Kubernetes और Volumes – Docker Volumes से कहीं ज़्यादा](#3-kubernetes-और-volumes--docker-volumes-से-कहीं-ज़्यादा)
4. [Kubernetes Volumes: Theory और Docker से तुलना](#4-kubernetes-volumes-theory-और-docker-से-तुलना)
5. [नया Deployment और Service बनाना](#5-नया-deployment-और-service-बनाना)
6. [Kubernetes Volumes के साथ शुरुआत](#6-kubernetes-volumes-के-साथ-शुरुआत)
7. [पहला Volume: "emptyDir" Type](#7-पहला-volume-emptydir-type)
8. [दूसरा Volume: "hostPath" Type](#8-दूसरा-volume-hostpath-type)
9. ["CSI" Volume Type को समझना](#9-csi-volume-type-को-समझना)
10. [Volumes से Persistent Volumes तक](#10-volumes-से-persistent-volumes-तक)
11. [Persistent Volume को Define करना](#11-persistent-volume-को-define-करना)
12. [Persistent Volume Claim बनाना](#12-persistent-volume-claim-बनाना)
13. [Pod में Claim का इस्तेमाल](#13-pod-में-claim-का-इस्तेमाल)
14. [Volumes बनाम Persistent Volumes](#14-volumes-बनाम-persistent-volumes)
15. [Environment Variables का इस्तेमाल](#15-environment-variables-का-इस्तेमाल)
16. [Environment Variables और ConfigMaps](#16-environment-variables-और-configmaps)
17. [सारांश](#17-सारांश)
18. [Resources](#18-resources)

---

## 1. परिचय

Containers **by default stateless** होते हैं: जब container restart होता है तो उसके अंदर लिखा हुआ data चला जाता है।
ये notes बताते हैं कि Kubernetes में data (**state**) कैसे रखें: Volumes, Persistent Volumes, और config को Environment Variables व ConfigMaps के ज़रिए कैसे pass करें।

**हम इसे क्यों पढ़ते हैं:** असली apps में state होती है – uploaded files, logs, DB data। अगर Pod crash हो या scale हो, तो users का data नहीं जाना चाहिए।

---

## 2. Starting Project और हम पहले से क्या जानते हैं

- Demo app: एक छोटी Node.js "story" API जो एक file (`story/text.txt`) में text लिखती है — `GET /story`, `POST /story`।
- Docker के साथ हमें पहले से पता है: **volumes** (named/anonymous) और **bind mounts** data को container के बाहर रखते हैं।
- Docker Compose में volume `docker-compose.yaml` में declare होता है। K8s में हम उसे **Pod spec** में declare करते हैं।

Data के प्रकार:

| प्रकार (Type) | उदाहरण (Example) | कहाँ रखें |
| ---- | ------- | ------------- |
| User-generated / app data | Uploads, DB rows | Database / persistent volume |
| अस्थायी (Temporary) app data | Cache, चल रहा user input | Memory / temp files |
| Container-specific | Logs, एक container की files | Volume |

---

## 3. Kubernetes और Volumes – Docker Volumes से कहीं ज़्यादा

K8s containers में volumes mount कर सकता है। बस Pod template में थोड़ा config जोड़ना होता है:
- कई **volume types / drivers** supported हैं: local (node पर), cloud (AWS EBS, EFS, Azure Disk/File, GCE disk), NFS, CSI…
- By default **volume की lifetime = Pod की lifetime**: यह container restarts में बचा रहता है, लेकिन जब **Pod** हटा दिया जाता है तब remove हो जाता है।

---

## 4. Kubernetes Volumes: Theory और Docker से तुलना

| Kubernetes Volumes | Docker Volumes |
| ------------------ | -------------- |
| कई drivers और types | असल में कोई driver/type support नहीं |
| ज़रूरी नहीं कि persistent हो (type पर निर्भर करता है) | Manually साफ़ करने तक persist रहता है |
| **Container** restarts और removals में बच जाता है | Container restarts और removals में बच जाता है |

---

## 5. नया Deployment और Service बनाना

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

समस्या: अगर container crash/restart हो गया → story file **खो** जाती है।

---

## 6. Kubernetes Volumes के साथ शुरुआत

**Pod spec** में दो steps:
1. `spec.volumes` – volume define करें (name + type)।
2. `containers[].volumeMounts` – उसे container के अंदर किसी path पर mount करें।

Types की पूरी सूची: https://kubernetes.io/docs/concepts/storage/volumes/#volume-types

---

## 7. पहला Volume: "emptyDir" Type

`emptyDir` = एक खाली directory जो **Pod** start होने पर बनती है; Pod जितनी देर चलता है उतनी देर रहती है।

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

- ✅ **Container** restarts में बच जाता है।
- ❌ Pod delete होने पर चला जाता है।
- ❌ **replicas > 1** होने पर हर Pod का **अपना** emptyDir होता है → data share नहीं होता।

---

## 8. दूसरा Volume: "hostPath" Type

`hostPath` = **node (host machine)** पर एक folder, जिसे उस node के सभी Pods share करते हैं (Docker bind mount की तरह)।

```yaml
      volumes:
        - name: story-volume
          hostPath:
            path: /data                 # path on the node
            type: DirectoryOrCreate
```

- ✅ **एक ही node** के कई Pods data share करते हैं।
- ✅ Pod delete होने पर भी बचा रहता है (data node पर है)।
- ❌ **दूसरे nodes** के Pods इसे नहीं देख पाते → सिर्फ़ single-node clusters (Minikube) या node-level files के लिए अच्छा है।

---

## 9. "CSI" Volume Type को समझना

**CSI = Container Storage Interface** – एक standard plugin interface जिससे कोई भी storage vendor K8s के लिए driver लिख सकता है।
- हर cloud service के लिए K8s built-in type ship करने के बजाय, vendors **CSI drivers** ship करते हैं (जैसे **AWS EFS CSI driver**, EBS CSI driver, Azure File CSI)।
- बहुत flexible – EKS deployment में AWS EFS के साथ इस्तेमाल होगा।

---

## 10. Volumes से Persistent Volumes तक

Normal volumes की समस्या: ये **Pod- और node-dependent** होते हैं। जब Pod हटा दिया जाता है / दूसरे node पर reschedule होता है, तो data जा सकता है।

**Persistent Volumes (PV)** इसे हल करते हैं:
- PV एक **standalone cluster resource** है, Pods और nodes से independent।
- **एक बार** define करें, कई Pods इस्तेमाल करें।
- Pods storage को **Persistent Volume Claim (PVC)** के ज़रिए request करते हैं।

```
          Cluster
  ┌───────────────────────────────┐
  │ Node1: Pod ─ PVC ─┐           │
  │ Node2: Pod ─ PVC ─┼──► PV ──► Storage (EBS / EFS / disk…)
  └───────────────────┘           │
```

---

## 11. Persistent Volume को Define करना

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

(`hostPath` PV सिर्फ़ single-node clusters पर काम करता है – Minikube के लिए ठीक है; cloud में EBS/EFS/CSI इस्तेमाल करें।)

---

## 12. Persistent Volume Claim बनाना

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

## 13. Pod में Claim का इस्तेमाल

```yaml
      volumes:
        - name: story-volume
          persistentVolumeClaim:
            claimName: host-pvc
```

**StorageClass** – K8s को बताता है कि storage कैसे provision करना है। Minikube में एक default होता है जिसका नाम `standard` है:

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

अब data Pod delete होने पर भी बचा रहता है और Pod के lifecycle से independent है।

---

## 14. Volumes बनाम Persistent Volumes

| Volume | Persistent Volume |
| ------ | ----------------- |
| Pod spec के **अंदर** define होता है | **Standalone** resource, Pod से बँधा नहीं |
| Lifetime Pod से बँधी है (type पर निर्भर) | Pod / Deployment delete होने पर भी बचा रहता है |
| हर Pod में config दोहराना पड़ता है; बड़े scale पर manage करना मुश्किल | एक बार define होता है, admins देते हैं, devs बस **claim** करते हैं |
| अस्थायी/Pod के अंदर shared data के लिए अच्छा | असली persistent data के लिए अच्छा |

---

## 15. Environment Variables का इस्तेमाल

```yaml
      containers:
        - name: story
          image: <dockerhub-user>/kub-data-demo:2
          env:
            - name: STORY_FOLDER
              value: 'story'
```

App इसे ऐसे पढ़ता है: `process.env.STORY_FOLDER`।

---

## 16. Environment Variables और ConfigMaps

**ConfigMap** key/value config को Deployment से **अलग** store करता है, ताकि उसे दोबारा इस्तेमाल किया जा सके।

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

> Sensitive values (passwords, keys) के लिए ConfigMap की जगह **Secret** इस्तेमाल करें।

---

## 17. सारांश

- Containers stateless होते हैं → data रखने के लिए **volumes** इस्तेमाल करें।
- `emptyDir` (Pod lifetime), `hostPath` (node folder), `csi` (vendor drivers) – सब **Pod-bound** volumes हैं।
- **PersistentVolume** = cluster-wide storage resource; **PVC** = Pod की उस पर request; **StorageClass** = storage कैसे provision होता है।
- Config `env` के ज़रिए, और **ConfigMap** से reusable (sensitive data के लिए **Secret**)।

---

## 18. Resources

- Volumes: https://kubernetes.io/docs/concepts/storage/volumes/
- Persistent Volumes: https://kubernetes.io/docs/concepts/storage/persistent-volumes/
- Storage Classes: https://kubernetes.io/docs/concepts/storage/storage-classes/
- ConfigMaps: https://kubernetes.io/docs/concepts/configuration/configmap/
- Secrets: https://kubernetes.io/docs/concepts/configuration/secret/
