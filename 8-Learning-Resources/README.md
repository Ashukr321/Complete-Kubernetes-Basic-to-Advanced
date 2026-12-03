# Learning Resources

Curated, mostly free resources to go from beginner to job-ready with Kubernetes. Start at the top of each list.

## 1. Official documentation

| Resource | Why use it |
| -------- | ---------- |
| [Kubernetes Docs – Concepts](https://kubernetes.io/docs/concepts/) | The source of truth for every object (Pod, Deployment, Service, Volume…). |
| [Cluster Architecture](https://kubernetes.io/docs/concepts/architecture/) | Control plane, nodes, controllers, the cloud controller manager. |
| [Kubernetes Components](https://kubernetes.io/docs/concepts/overview/components/) | One page that names every component and what it does. |
| [Kubernetes Basics tutorial](https://kubernetes.io/docs/tutorials/kubernetes-basics/) | Official step-by-step: deploy, expose, scale, update. |
| [kubectl Quick Reference](https://kubernetes.io/docs/reference/kubectl/quick-reference/) | The cheat sheet you'll keep open all day. |
| [API Reference](https://kubernetes.io/docs/reference/kubernetes-api/) | Every YAML field explained (also: `kubectl explain <resource>`). |
| [Tasks](https://kubernetes.io/docs/tasks/) | Short how-to guides: probes, ConfigMaps, Secrets, volumes… |

## 2. Local clusters & tools

| Tool | Use |
| ---- | --- |
| [Minikube](https://minikube.sigs.k8s.io/docs/start/) | Single-node local cluster used in this course. |
| [kind](https://kind.sigs.k8s.io/) | Kubernetes in Docker – fast, great for CI and multi-node practice. |
| [k3d / k3s](https://k3d.io/) | Lightweight Kubernetes, low RAM. |
| [Lens / Freelens](https://github.com/freelensapp/freelens) | Desktop GUI to explore a cluster. |
| [k9s](https://k9scli.io/) | Terminal UI for kubectl – very productive. |
| [Helm](https://helm.sh/docs/) | Package manager for Kubernetes apps (charts). |

## 3. Hands-on practice (in the browser)

| Resource | Notes |
| -------- | ----- |
| [Killercoda – Kubernetes](https://killercoda.com/kubernetes) | Free interactive scenarios on real clusters. |
| [Kubernetes the Hard Way](https://github.com/kelseyhightower/kubernetes-the-hard-way) | Build a cluster by hand to really understand the architecture. |
| [Play with Kubernetes](https://labs.play-with-k8s.com/) | Free temporary cluster in the browser. |

## 4. Cloud (managed Kubernetes)

| Resource | Notes |
| -------- | ----- |
| [Amazon EKS User Guide](https://docs.aws.amazon.com/eks/latest/userguide/) | Used in section 5. |
| [EKS Best Practices Guide](https://docs.aws.amazon.com/eks/latest/best-practices/) | Security, networking, autoscaling, cost. |
| [eksctl](https://eksctl.io/) | Create EKS clusters with one command. |
| [AKS docs](https://learn.microsoft.com/azure/aks/) · [GKE docs](https://cloud.google.com/kubernetes-engine/docs) | Same K8s, other clouds. |

## 5. Certifications (for the job switch)

| Exam | Focus |
| ---- | ----- |
| [KCNA](https://training.linuxfoundation.org/certification/kubernetes-cloud-native-associate/) | Entry level, multiple choice – concepts & ecosystem. |
| [CKAD](https://training.linuxfoundation.org/certification/certified-kubernetes-application-developer-ckad/) | Hands-on – deploying & configuring apps. |
| [CKA](https://training.linuxfoundation.org/certification/certified-kubernetes-administrator-cka/) | Hands-on – cluster administration & troubleshooting. Most asked for in DevOps jobs. |
| [CKS](https://training.linuxfoundation.org/certification/certified-kubernetes-security-specialist/) | Security (needs CKA first). |

## 6. Going further

- [CNCF Landscape](https://landscape.cncf.io/) – the whole cloud-native ecosystem on one map.
- [Kubernetes Blog](https://kubernetes.io/blog/) – release notes and deep dives.
- [Learnk8s articles](https://learnk8s.io/articles) – excellent visual explanations (networking, scaling, troubleshooting flowchart).
- [Production checklist – Kubernetes docs](https://kubernetes.io/docs/setup/production-environment/) – what changes when you go to production.

## 7. Suggested learning path

1. Sections 1–2 of these notes + the official *Kubernetes Basics* tutorial.
2. Practice every kubectl command on Minikube or kind until you don't need the notes.
3. Sections 3–4 (storage, networking) + Killercoda scenarios.
4. Section 5 (EKS) – deploy once on a real cloud, then **delete everything**.
5. Learn Helm and Ingress, then go through the **Interview Questions** section.
6. Prepare for CKAD or CKA.
