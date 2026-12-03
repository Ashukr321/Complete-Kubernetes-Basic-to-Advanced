# Interview Questions: Storage and Configuration

Yeh questions volumes, PV/PVC/StorageClass, ConfigMaps, Secrets aur StatefulSets ke baare mein hain.

## Beginner

### Q1. Volumes kyun chahiye? Container restart hone par data ka kya hota hai?

- Container ka filesystem **ephemeral** hota hai: container restart ho ya Pod delete ho jaye to data chala jata hai.
- **Volume** ek directory hai jo Pod ke containers ko available hoti hai; `spec.volumes` mein declare hoti hai aur `volumeMounts` se mount hoti hai.
- Volumes container restarts se bach jaate hain; **PersistentVolumes** Pod ke delete hone ke baad bhi bache rehte hain.

### Q2. `emptyDir` kya hai?

- Pod jab Node par assign hota hai tab khaali banta hai; Pod us Node se hatne par **delete ho jata hai**.
- Container restarts se bach jata hai, same Pod ke containers ke beech share hota hai.
- Uses: scratch space, cache, sidecar ke saath files share karna. `medium: Memory` se tmpfs (RAM) ban jata hai.

### Q3. `hostPath` kya hai? Ise discourage kyun karte hain?

- **Node ke filesystem** ki file ya directory Pod mein mount karta hai.
- Data ek Node se bandha hota hai: Pod kisi aur Node par reschedule ho to data wahan nahi hota.
- Security risk: host filesystem ka access. Sirf node agents (log collectors, monitoring) ya single-node dev clusters ke liye use karo.

### Q4. CSI kya hai?

- **Container Storage Interface**: ek standard API taaki storage vendors drivers likh sakein (jaise AWS EBS CSI, EFS CSI, Ceph) jo Kubernetes core code badle bina kaam karein.
- Purane in-tree volume plugins ko replace kiya; EKS par EBS/EFS CSI driver add-on install karte hain.
- Dynamic provisioning, snapshots aur volume expansion enable karta hai.

### Q5. PV aur PVC kya hain?

| Object | Role |
| ------ | ---- |
| **PersistentVolume (PV)** | Cluster-level storage ka tukda (admin ya dynamic provisioner banata hai) |
| **PersistentVolumeClaim (PVC)** | Namespace mein user ki storage ki request (size, access mode, class) |

- PVC matching PV se **bind** hota hai; Pod PVC ko reference karta hai, PV ko nahi. Isse developers storage details se alag rehte hain.
```yaml
volumes:
  - name: data
    persistentVolumeClaim:
      claimName: my-pvc
```

### Q6. ConfigMap vs Secret?

| | ConfigMap | Secret |
| - | --------- | ------ |
| Kya rakhta hai | Non-sensitive config | Sensitive data (passwords, tokens, keys) |
| Encoding | Plain text | base64 (**encryption nahi**) |
| Extras | | At rest encrypt ho sakta hai, tighter RBAC, tmpfs mounts |

- Dono 1 MiB tak limited hain aur namespaced hain.

## Intermediate

### Q7. PV access modes kya hain?

- **ReadWriteOnce (RWO)**: ek **Node** read-write kar sakta hai (EBS ke liye typical).
- **ReadOnlyMany (ROX)**: kai Nodes read-only.
- **ReadWriteMany (RWX)**: kai Nodes read-write (NFS, EFS, CephFS).
- **ReadWriteOncePod (RWOP)**: sirf ek Pod read-write kar sakta hai.
- EBS RWX nahi kar sakta; alag Nodes ke Pods ke beech shared storage ke liye EFS/NFS use karo.

### Q8. Static vs dynamic provisioning?

- **Static**: admin haath se PVs pehle se banata hai; PVCs matching PV se bind hote hain.
- **Dynamic**: PVC **StorageClass** ko reference karta hai; provisioner on demand PV (aur cloud disk) automatically banata hai.
- Cloud clusters mein dynamic hi norm hai.

### Q9. StorageClass kya hai?

- Storage ki ek "class" define karta hai: provisioner, parameters (disk type gp3/io1, encryption), `reclaimPolicy`, `volumeBindingMode`, `allowVolumeExpansion`.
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
- Ek class ko **default** (annotation se) mark kar sakte hain taaki bina `storageClassName` wale PVCs use karein.

### Q10. Reclaim policies kya hain?

- PVC delete hone par PV (aur data) ka kya hota hai:
  - **Delete**: PV aur underlying disk delete ho jaate hain (dynamic ka default).
  - **Retain**: PV aur data bache rehte hain; status `Released`, manually clean/re-bind karna padta hai (important data ke liye).
  - **Recycle**: deprecated.
- Badalne ke liye `kubectl patch pv <pv> -p '{"spec":{"persistentVolumeReclaimPolicy":"Retain"}}'`.

### Q11. `volumeBindingMode: WaitForFirstConsumer` kya karta hai?

- Volume create/bind karna tab tak delay karta hai jab tak PVC use karne wala Pod schedule na ho jaye.
- Zone-bound disks (EBS) ke liye important: volume **Pod ke Node ke same AZ** mein banta hai. `Immediate` aise AZ mein bana sakta hai jahan Pod chal hi nahi sakta.

### Q12. Pod mein ConfigMap kaise consume karte hain? Env vs volume mount?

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
| Method | Change ke baad update? | Notes |
| ------ | --------------------- | ----- |
| **Env vars** | Nahi, Pod restart chahiye | Simple, kam values ke liye theek |
| **Volume mount** | Haan, files eventually update hoti hain (~1 min), `subPath` ko chhodkar | Config files ke liye acha; app ko reload karna padega |

- Restart trigger karne ke liye: `kubectl rollout restart deployment/<name>` (ya hash annotation / Reloader use karo).

### Q13. Secret kaise banate hain aur kya yeh secure hai?

```bash
kubectl create secret generic db-secret --from-literal=password='S3cret!'
kubectl create secret docker-registry regcred --docker-server=... --docker-username=... --docker-password=...
```
- Default mein etcd mein values sirf base64 encoded hoti hain: jiske paas `get secret` RBAC ya etcd access hai woh padh sakta hai.
- Harden karo: **encryption at rest**, minimal RBAC, Git mein commit mat karo (Sealed Secrets, SOPS, External Secrets Operator with AWS Secrets Manager/Vault use karo), env vars ki jagah volume mounts prefer karo (env logs/child processes mein leak hota hai).

### Q14. StatefulSet kya hai aur Deployment se kaise alag hai?

| | Deployment | StatefulSet |
| - | ---------- | ----------- |
| Pod names | Random (`web-7d9f-xk2`) | Stable ordinal (`db-0`, `db-1`) |
| Storage | Shared/ephemeral | `volumeClaimTemplates` se **per-Pod PVC**, reschedule par bhi rehta hai |
| Network identity | Badalti hai | **Headless Service** se stable DNS (`db-0.db.ns.svc`) |
| Start/stop order | Parallel | Default mein ordered (0, 1, 2...) |

- Databases, Kafka, ZooKeeper etc. ke liye use hota hai. Scale down ya StatefulSet delete karne par PVCs **delete nahi hote**.

## Advanced / Scenario-based

### Q15. PVC `Pending` mein atka hai. Troubleshoot kaise karoge?

```bash
kubectl describe pvc <pvc>        # Events explain why
kubectl get sc ; kubectl get pv
```
- Static binding ke liye koi matching PV nahi (size, access mode, ya class).
- `storageClassName` mein typo, ya default StorageClass nahi hai.
- CSI driver install nahi hai ya IAM permissions nahi hain (EKS par EBS CSI).
- `WaitForFirstConsumer`: PVC **by design** Pending rehta hai jab tak koi Pod use na kare.

### Q16. EBS volume use karne wala Pod doosre AZ mein reschedule hua aur start nahi ho raha. Kyun, aur fix kaise karoge?

- EBS volumes **AZ-specific** aur RWO hote hain; Pod doosre AZ se attach nahi kar sakta (`Volume node affinity conflict`).
- Fix: `WaitForFirstConsumer` use karo, Pods ko volume ke AZ mein pin karo (PV ki node affinity yeh karti hai), us AZ mein Nodes ensure karo, ya **EFS** (multi-AZ, RWX) use karo, ya app-level replication.
- Node failure par volume kuch minutes tak attached reh sakta hai (multi-attach error) jab tak detach na ho.

### Q17. PVC ko 10Gi se 50Gi expand karna hai. Kaise?

- StorageClass mein `allowVolumeExpansion: true` hona chahiye aur CSI driver support karna chahiye.
```bash
kubectl patch pvc data -p '{"spec":{"resources":{"requests":{"storage":"50Gi"}}}}'
```
- Kai CSI drivers online expansion karte hain; warna Pod restart karo taaki filesystem resize ho. **Shrink support nahi hai.**

### Q18. ConfigMap mein config badla lekin app abhi bhi purani values use kar raha hai. Kyun?

- Agar **env vars** se use ho raha hai: yeh container start par padhe jaate hain, isliye restart karo (`kubectl rollout restart`).
- Agar **volume-mounted** hai: kubelet sync delay ke baad update hota hai; `subPath` mounts update nahi hote; app ko file dobara padhni padegi ya hot reload support karna hoga.
- Immutable ConfigMaps (`immutable: true`) kabhi update nahi hote; naye naam (versioned) se naya banao aur Deployment update karo.
- Best practice: Pod template mein hash daalo taaki config change rolling update trigger kare.

### Q19. Kubernetes par stateful app ka data backup aur restore kaise karoge?

- **VolumeSnapshots** (CSI): PVC se `VolumeSnapshot` banao, phir `dataSource` mein snapshot reference karke naya PVC banao.
- Tools: **Velero** (manifests plus PV snapshots/restic ko S3 mein backup karta hai), cloud snapshots (EBS snapshots, AWS Backup).
- Databases ke liye application-consistent backups (`pg_dump`, operator-based backups) plus storage snapshots prefer karo; restores regularly test karo.

### Q20. StatefulSet delete ya scale down karne par data ka kya hota hai? Delete aur recreate scenario samjhao.

- StatefulSet delete (ya scale down) karne se Pods hat jaate hain lekin **PVCs aur PVs bache rehte hain** (safety default; naye versions mein `persistentVolumeClaimRetentionPolicy` se badal sakte hain).
- Same naam aur `volumeClaimTemplates` ke saath StatefulSet dobara banao: `db-0` wapas `data-db-0` se attach ho jata hai, isliye data preserved rehta hai.
- Data sach mein hatana ho to PVCs delete karo (`kubectl delete pvc -l app=db`), phir PV deletion reclaim policy ke hisaab se hota hai (Delete disk hata deta hai, Retain rakhta hai).
