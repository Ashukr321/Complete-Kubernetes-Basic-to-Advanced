# Interview Questions: Storage and Configuration

ये प्रश्न volumes, PV/PVC/StorageClass, ConfigMaps, Secrets और StatefulSets के बारे में हैं।

## Beginner

### Q1. Volumes क्यों चाहिए? Container restart होने पर data का क्या होता है?

- Container का filesystem **ephemeral** होता है: container restart हो या Pod delete हो जाए तो data चला जाता है।
- **Volume** एक directory है जो Pod के containers को available होती है; `spec.volumes` में declare होती है और `volumeMounts` से mount होती है।
- Volumes container restarts से बच जाते हैं; **PersistentVolumes** Pod के delete होने के बाद भी बचे रहते हैं।

### Q2. `emptyDir` क्या है?

- Pod जब Node पर assign होता है तब खाली बनता है; Pod उस Node से हटने पर **delete हो जाता है**।
- Container restarts से बच जाता है, same Pod के containers के बीच share होता है।
- Uses: scratch space, cache, sidecar के साथ files share करना। `medium: Memory` से tmpfs (RAM) बन जाता है।

### Q3. `hostPath` क्या है? इसे discourage क्यों करते हैं?

- **Node के filesystem** की file या directory को Pod में mount करता है।
- Data एक Node से बँधा होता है: Pod किसी और Node पर reschedule हो तो data वहाँ नहीं होता।
- Security risk: host filesystem का access। सिर्फ़ node agents (log collectors, monitoring) या single-node dev clusters के लिए इस्तेमाल करें।

### Q4. CSI क्या है?

- **Container Storage Interface**: एक standard API ताकि storage vendors drivers लिख सकें (जैसे AWS EBS CSI, EFS CSI, Ceph) जो Kubernetes core code बदले बिना काम करें।
- पुराने in-tree volume plugins को replace किया; EKS पर EBS/EFS CSI driver add-on install करते हैं।
- Dynamic provisioning, snapshots और volume expansion enable करता है।

### Q5. PV और PVC क्या हैं?

| Object | Role |
| ------ | ---- |
| **PersistentVolume (PV)** | Cluster-level storage का टुकड़ा (admin या dynamic provisioner बनाता है) |
| **PersistentVolumeClaim (PVC)** | Namespace में user की storage की request (size, access mode, class) |

- PVC matching PV से **bind** होता है; Pod PVC को reference करता है, PV को नहीं। इससे developers storage details से अलग रहते हैं।
```yaml
volumes:
  - name: data
    persistentVolumeClaim:
      claimName: my-pvc
```

### Q6. ConfigMap vs Secret?

| | ConfigMap | Secret |
| - | --------- | ------ |
| क्या रखता है | Non-sensitive config | Sensitive data (passwords, tokens, keys) |
| Encoding | Plain text | base64 (**encryption नहीं**) |
| Extras | | At rest encrypt हो सकता है, tighter RBAC, tmpfs mounts |

- दोनों 1 MiB तक limited हैं और namespaced हैं।

## Intermediate

### Q7. PV access modes क्या हैं?

- **ReadWriteOnce (RWO)**: एक **Node** read-write कर सकता है (EBS के लिए typical)।
- **ReadOnlyMany (ROX)**: कई Nodes read-only।
- **ReadWriteMany (RWX)**: कई Nodes read-write (NFS, EFS, CephFS)।
- **ReadWriteOncePod (RWOP)**: सिर्फ़ एक Pod read-write कर सकता है।
- EBS RWX नहीं कर सकता; अलग Nodes के Pods के बीच shared storage के लिए EFS/NFS इस्तेमाल करें।

### Q8. Static vs dynamic provisioning?

- **Static**: admin हाथ से PVs पहले से बनाता है; PVCs matching PV से bind होते हैं।
- **Dynamic**: PVC **StorageClass** को reference करता है; provisioner on demand PV (और cloud disk) अपने-आप बनाता है।
- Cloud clusters में dynamic ही norm है।

### Q9. StorageClass क्या है?

- Storage की एक "class" define करता है: provisioner, parameters (disk type gp3/io1, encryption), `reclaimPolicy`, `volumeBindingMode`, `allowVolumeExpansion`।
```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata: { name: fast }
provisioner: ebs.csi.aws.com
parameters: { type: gp3 }
reclaimPolicy: Delete
volumeBindingMode: WaitForFirstConsumer
allowVolumeExpansion: true
```
- एक class को **default** (annotation से) mark कर सकते हैं ताकि बिना `storageClassName` वाले PVCs उसे इस्तेमाल करें।

### Q10. Reclaim policies क्या हैं?

- PVC delete होने पर PV (और data) का क्या होता है:
  - **Delete**: PV और underlying disk delete हो जाते हैं (dynamic का default)।
  - **Retain**: PV और data बचे रहते हैं; status `Released`, manually clean/re-bind करना पड़ता है (important data के लिए)।
  - **Recycle**: deprecated।
- बदलने के लिए `kubectl patch pv <pv> -p '{"spec":{"persistentVolumeReclaimPolicy":"Retain"}}'`।

### Q11. `volumeBindingMode: WaitForFirstConsumer` क्या करता है?

- Volume create/bind करना तब तक delay करता है जब तक PVC इस्तेमाल करने वाला Pod schedule न हो जाए।
- Zone-bound disks (EBS) के लिए ज़रूरी: volume **Pod के Node के same AZ** में बनता है। `Immediate` ऐसे AZ में बना सकता है जहाँ Pod चल ही नहीं सकता।

### Q12. Pod में ConfigMap कैसे consume करते हैं? Env vs volume mount?

```yaml
env:
  - name: LOG_LEVEL
    valueFrom: { configMapKeyRef: { name: app-config, key: log_level } }
envFrom:
  - configMapRef: { name: app-config }
volumes:
  - name: cfg
    configMap: { name: app-config }
```
| Method | Change के बाद update? | Notes |
| ------ | --------------------- | ----- |
| **Env vars** | नहीं, Pod restart चाहिए | Simple, कम values के लिए ठीक |
| **Volume mount** | हाँ, files eventually update होती हैं (~1 min), `subPath` को छोड़कर | Config files के लिए अच्छा; app को reload करना पड़ेगा |

- Restart trigger करने के लिए: `kubectl rollout restart deployment/<name>` (या hash annotation / Reloader इस्तेमाल करें)।

### Q13. Secret कैसे बनाते हैं और क्या यह secure है?

```bash
kubectl create secret generic db-secret --from-literal=password='S3cret!'
kubectl create secret docker-registry regcred --docker-server=... --docker-username=... --docker-password=...
```
- Default में etcd में values सिर्फ़ base64 encoded होती हैं: जिसके पास `get secret` RBAC या etcd access है वह पढ़ सकता है।
- Harden करें: **encryption at rest**, minimal RBAC, Git में commit न करें (Sealed Secrets, SOPS, External Secrets Operator with AWS Secrets Manager/Vault इस्तेमाल करें), env vars की जगह volume mounts को प्राथमिकता दें (env logs/child processes में leak होता है)।

### Q14. StatefulSet क्या है और Deployment से कैसे अलग है?

| | Deployment | StatefulSet |
| - | ---------- | ----------- |
| Pod names | Random (`web-7d9f-xk2`) | Stable ordinal (`db-0`, `db-1`) |
| Storage | Shared/ephemeral | `volumeClaimTemplates` से **per-Pod PVC**, reschedule पर भी रहता है |
| Network identity | बदलती है | **Headless Service** से stable DNS (`db-0.db.ns.svc`) |
| Start/stop order | Parallel | Default में ordered (0, 1, 2...) |

- Databases, Kafka, ZooKeeper आदि के लिए इस्तेमाल होता है। Scale down या StatefulSet delete करने पर PVCs **delete नहीं होते**।

## Advanced / Scenario-based

### Q15. PVC `Pending` में अटका है। Troubleshoot कैसे करेंगे?

```bash
kubectl describe pvc <pvc>        # Events explain why
kubectl get sc ; kubectl get pv
```
- Static binding के लिए कोई matching PV नहीं (size, access mode, या class)।
- `storageClassName` में typo, या default StorageClass नहीं है।
- CSI driver install नहीं है या IAM permissions नहीं हैं (EKS पर EBS CSI)।
- `WaitForFirstConsumer`: PVC **by design** Pending रहता है जब तक कोई Pod उसे इस्तेमाल न करे।

### Q16. EBS volume इस्तेमाल करने वाला Pod दूसरे AZ में reschedule हुआ और start नहीं हो रहा। क्यों, और fix कैसे करेंगे?

- EBS volumes **AZ-specific** और RWO होते हैं; Pod दूसरे AZ से attach नहीं कर सकता (`Volume node affinity conflict`)।
- Fix: `WaitForFirstConsumer` इस्तेमाल करें, Pods को volume के AZ में pin करें (PV की node affinity यह करती है), उस AZ में Nodes सुनिश्चित करें, या **EFS** (multi-AZ, RWX) इस्तेमाल करें, या app-level replication।
- Node failure पर volume कुछ minutes तक attached रह सकता है (multi-attach error) जब तक detach न हो।

### Q17. PVC को 10Gi से 50Gi expand करना है। कैसे?

- StorageClass में `allowVolumeExpansion: true` होना चाहिए और CSI driver को support करना चाहिए।
```bash
kubectl patch pvc data -p '{"spec":{"resources":{"requests":{"storage":"50Gi"}}}}'
```
- कई CSI drivers online expansion करते हैं; वरना Pod restart करें ताकि filesystem resize हो। **Shrink support नहीं है।**

### Q18. ConfigMap में config बदला लेकिन app अब भी पुरानी values इस्तेमाल कर रहा है। क्यों?

- अगर **env vars** से इस्तेमाल हो रहा है: ये container start पर पढ़े जाते हैं, इसलिए restart करें (`kubectl rollout restart`)।
- अगर **volume-mounted** है: kubelet sync delay के बाद update होता है; `subPath` mounts update नहीं होते; app को file दोबारा पढ़नी पड़ेगी या hot reload support करना होगा।
- Immutable ConfigMaps (`immutable: true`) कभी update नहीं होते; नए नाम (versioned) से नया बनाएँ और Deployment update करें।
- Best practice: Pod template में hash डालें ताकि config change rolling update trigger करे।

### Q19. Kubernetes पर stateful app का data backup और restore कैसे करेंगे?

- **VolumeSnapshots** (CSI): PVC से `VolumeSnapshot` बनाएँ, फिर `dataSource` में snapshot reference करके नया PVC बनाएँ।
- Tools: **Velero** (manifests plus PV snapshots/restic को S3 में backup करता है), cloud snapshots (EBS snapshots, AWS Backup)।
- Databases के लिए application-consistent backups (`pg_dump`, operator-based backups) plus storage snapshots को प्राथमिकता दें; restores नियमित रूप से test करें।

### Q20. StatefulSet delete या scale down करने पर data का क्या होता है? Delete और recreate scenario समझाइए।

- StatefulSet delete (या scale down) करने से Pods हट जाते हैं लेकिन **PVCs और PVs बचे रहते हैं** (safety default; नए versions में `persistentVolumeClaimRetentionPolicy` से बदल सकते हैं)।
- Same नाम और `volumeClaimTemplates` के साथ StatefulSet दोबारा बनाएँ: `db-0` वापस `data-db-0` से attach हो जाता है, इसलिए data preserved रहता है।
- Data सच में हटाना हो तो PVCs delete करें (`kubectl delete pvc -l app=db`), फिर PV deletion reclaim policy के अनुसार होता है (Delete disk हटा देता है, Retain रखता है)।
