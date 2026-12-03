# Interview Questions: Storage and Configuration

Questions on volumes, PV/PVC/StorageClass, ConfigMaps, Secrets, and StatefulSets.

## Beginner

### Q1. Why do we need volumes? What happens to data when a container restarts?

- A container's filesystem is **ephemeral**: when the container is restarted or the Pod is deleted, its data is lost.
- A **volume** is a directory made available to containers in a Pod and is declared in `spec.volumes` and mounted via `volumeMounts`.
- Volumes outlive container restarts; **PersistentVolumes** outlive the Pod itself.

### Q2. What is `emptyDir`?

- Created empty when the Pod is assigned to a Node; **deleted when the Pod is removed** from that Node.
- Survives container restarts, shared between containers of the same Pod.
- Uses: scratch space, cache, sidecar sharing files. `medium: Memory` makes it tmpfs (RAM).

### Q3. What is `hostPath`? Why is it discouraged?

- Mounts a file or directory from the **Node's filesystem** into the Pod.
- Data is tied to one Node: if the Pod is rescheduled elsewhere, the data is not there.
- Security risk: access to the host filesystem. Use only for node agents (log collectors, monitoring) or single-node dev clusters.

### Q4. What is CSI?

- **Container Storage Interface**: a standard API so storage vendors write drivers (e.g. AWS EBS CSI, EFS CSI, Ceph) that work with Kubernetes without changing core code.
- Replaced the old in-tree volume plugins; on EKS you install the EBS/EFS CSI driver add-on.
- Enables dynamic provisioning, snapshots, and volume expansion.

### Q5. What are PV and PVC?

| Object | Role |
| ------ | ---- |
| **PersistentVolume (PV)** | Cluster-level piece of storage (admin or dynamic provisioner creates it) |
| **PersistentVolumeClaim (PVC)** | A user's request for storage (size, access mode, class) in a namespace |

- A PVC **binds** to a matching PV; the Pod references the PVC, not the PV. This decouples developers from storage details.
```yaml
volumes:
  - name: data
    persistentVolumeClaim:
      claimName: my-pvc
```

### Q6. ConfigMap vs Secret?

| | ConfigMap | Secret |
| - | --------- | ------ |
| Holds | Non-sensitive config | Sensitive data (passwords, tokens, keys) |
| Encoding | Plain text | base64 (**not encryption**) |
| Extras | | Can be encrypted at rest, tighter RBAC, tmpfs mounts |

- Both are limited to 1 MiB and are namespaced.

## Intermediate

### Q7. What are PV access modes?

- **ReadWriteOnce (RWO)**: read-write by a single **Node** (typical for EBS).
- **ReadOnlyMany (ROX)**: read-only by many Nodes.
- **ReadWriteMany (RWX)**: read-write by many Nodes (NFS, EFS, CephFS).
- **ReadWriteOncePod (RWOP)**: read-write by a single Pod only.
- EBS cannot do RWX; for shared storage across Pods on different Nodes use EFS/NFS.

### Q8. Static vs dynamic provisioning?

- **Static**: admin pre-creates PVs by hand; PVCs bind to a matching one.
- **Dynamic**: PVC references a **StorageClass**; the provisioner creates the PV (and the cloud disk) automatically on demand.
- Dynamic is the norm in cloud clusters.

### Q9. What is a StorageClass?

- Defines a "class" of storage: provisioner, parameters (disk type gp3/io1, encryption), `reclaimPolicy`, `volumeBindingMode`, `allowVolumeExpansion`.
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
- One class can be marked **default** (annotation) so PVCs without `storageClassName` use it.

### Q10. What are reclaim policies?

- What happens to the PV (and data) when its PVC is deleted:
  - **Delete**: PV and the underlying disk are deleted (default for dynamic).
  - **Retain**: PV and data kept; status `Released`, must be cleaned/re-bound manually (use for important data).
  - **Recycle**: deprecated.
- Change with `kubectl patch pv <pv> -p '{"spec":{"persistentVolumeReclaimPolicy":"Retain"}}'`.

### Q11. What does `volumeBindingMode: WaitForFirstConsumer` do?

- Delays creating/binding the volume until a Pod using the PVC is scheduled.
- Important for zone-bound disks (EBS): the volume is created in the **same AZ as the Pod's Node**. `Immediate` may create it in an AZ where the Pod cannot run.

### Q12. How can you consume a ConfigMap in a Pod? Env vs volume mount?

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
| Method | Updates after change? | Notes |
| ------ | --------------------- | ----- |
| **Env vars** | No, needs Pod restart | Simple, good for few values |
| **Volume mount** | Yes, files updated eventually (~1 min), except with `subPath` | Good for config files; app must reload |

- Trigger a restart: `kubectl rollout restart deployment/<name>` (or use a hash annotation / Reloader).

### Q13. How do you create a Secret and is it secure?

```bash
kubectl create secret generic db-secret --from-literal=password='S3cret!'
kubectl create secret docker-registry regcred --docker-server=... --docker-username=... --docker-password=...
```
- Values are only base64 encoded in etcd by default: anyone with `get secret` RBAC or etcd access can read them.
- Harden: **encryption at rest**, minimal RBAC, avoid committing to Git (use Sealed Secrets, SOPS, External Secrets Operator with AWS Secrets Manager/Vault), prefer volume mounts over env vars (env leaks into logs/child processes).

### Q14. What is a StatefulSet and how does it differ from a Deployment?

| | Deployment | StatefulSet |
| - | ---------- | ----------- |
| Pod names | Random (`web-7d9f-xk2`) | Stable ordinal (`db-0`, `db-1`) |
| Storage | Shared/ephemeral | **Per-Pod PVC** via `volumeClaimTemplates`, kept on reschedule |
| Network identity | Changes | Stable DNS via a **headless Service** (`db-0.db.ns.svc`) |
| Start/stop order | Parallel | Ordered (0, 1, 2...) by default |

- Use for databases, Kafka, ZooKeeper, etc. PVCs are **not deleted** when scaling down or deleting the StatefulSet.

## Advanced / Scenario-based

### Q15. A PVC is stuck in `Pending`. How do you troubleshoot?

```bash
kubectl describe pvc <pvc>        # Events explain why
kubectl get sc ; kubectl get pv
```
- No matching PV (size, access mode, or class) for static binding.
- `storageClassName` typo, or no default StorageClass.
- CSI driver not installed or lacks IAM permissions (EBS CSI on EKS).
- `WaitForFirstConsumer`: PVC stays Pending **by design** until a Pod uses it.

### Q16. A Pod using an EBS volume is rescheduled to another AZ and fails to start. Why, and how do you fix it?

- EBS volumes are **AZ-specific** and RWO; Pod cannot attach it from another AZ (`Volume node affinity conflict`).
- Fix: use `WaitForFirstConsumer`, pin Pods to the volume's AZ (the PV's node affinity does this), ensure Nodes exist in that AZ, or use **EFS** (multi-AZ, RWX), or app-level replication.
- Also a Node failure may leave volume attached for a few minutes (multi-attach error) until detached.

### Q17. You need to expand a PVC from 10Gi to 50Gi. How?

- StorageClass must have `allowVolumeExpansion: true` and the CSI driver must support it.
```bash
kubectl patch pvc data -p '{"spec":{"resources":{"requests":{"storage":"50Gi"}}}}'
```
- Online expansion works for many CSI drivers; otherwise restart the Pod so the filesystem is resized. **Shrinking is not supported.**

### Q18. Config changed in a ConfigMap but the app still uses old values. Why?

- If used via **env vars**: they are read at container start, so restart (`kubectl rollout restart`).
- If **volume-mounted**: updated after kubelet sync delay; not updated for `subPath` mounts; the app may need to re-read the file or support hot reload.
- Immutable ConfigMaps (`immutable: true`) never update; create a new one with a new name (versioned) and update the Deployment.
- Best practice: roll config via a hash in the Pod template so a change triggers a rolling update.

### Q19. How do you back up and restore data of a stateful app on Kubernetes?

- **VolumeSnapshots** (CSI): create a `VolumeSnapshot` from a PVC, then a new PVC with `dataSource` referencing the snapshot.
- Tools: **Velero** (backs up manifests plus PV snapshots/restic to S3), cloud snapshots (EBS snapshots, AWS Backup).
- For databases prefer application-consistent backups (`pg_dump`, operator-based backups) plus storage snapshots; test restores regularly.

### Q20. What happens to the data when you delete a StatefulSet or scale it down? Walk through a delete and recreate scenario.

- Deleting the StatefulSet (or scaling down) removes Pods but **keeps the PVCs and PVs** (safety default; `persistentVolumeClaimRetentionPolicy` can change this in newer versions).
- Recreate the StatefulSet with the same name and `volumeClaimTemplates`: `db-0` re-attaches to `data-db-0`, so data is preserved.
- To truly remove data: delete the PVCs (`kubectl delete pvc -l app=db`), and PV deletion then follows the reclaim policy (Delete removes the disk, Retain keeps it).
