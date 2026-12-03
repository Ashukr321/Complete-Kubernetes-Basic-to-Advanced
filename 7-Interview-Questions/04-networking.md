# Interview Questions: Kubernetes Networking

Common interview questions on Pod networking, Services, DNS, Ingress and NetworkPolicy, from basic definitions to real debugging scenarios.

## Beginner

### Q1. What is the Kubernetes networking model?

Kubernetes enforces three rules, implemented by the CNI plugin:
- Every Pod gets its own unique IP address.
- Any Pod can reach any other Pod by IP, without NAT, across nodes.
- Agents on a node (kubelet) can reach all Pods on that node.

Pod IPs are flat and cluster-wide. But they are ephemeral, so you never hardcode them. You use a Service instead.

### Q2. How do containers inside the same Pod communicate?

- All containers in a Pod share one network namespace: same IP, same port space.
- They talk to each other over `localhost:<port>`.
- Two containers in one Pod cannot listen on the same port (port conflict).
- Containers in different Pods cannot use `localhost`. They need the Pod IP or a Service.

### Q3. How does Pod-to-Pod communication work across nodes?

- Each node gets a Pod CIDR (e.g. `10.244.1.0/24`) and Pods get IPs from it.
- The CNI plugin sets up routes, an overlay (VXLAN/IPIP) or a native VPC network so Pod A on node 1 can reach Pod B on node 2 directly.
- On EKS, the VPC CNI gives Pods real VPC IPs, so no overlay is needed.
- Pod IPs change on restart, so Pod-to-Pod calls should go through a Service.

### Q4. What is a Service and why do we need it?

A Service gives a group of Pods (selected by labels) one stable virtual IP and DNS name, and load-balances traffic across the healthy ones.
- Pods are created and destroyed, so their IPs change.
- The Service tracks ready Pods through EndpointSlices.
- Pods that fail the readiness probe are removed from the endpoints.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: backend
spec:
  selector:
    app: backend
  ports:
    - port: 80
      targetPort: 8080
```

### Q5. What are the Service types?

| Type | What it does | Typical use |
|------|--------------|-------------|
| ClusterIP (default) | Virtual IP reachable only inside the cluster | Internal backend/DB |
| NodePort | Opens a port (30000-32767) on every node, on top of ClusterIP | Quick tests, on-prem |
| LoadBalancer | Asks the cloud for an external load balancer, on top of NodePort | Public apps on EKS/GKE/AKS |
| ExternalName | DNS CNAME to an external hostname, no proxying | Point to an external DB/API |
| Headless (`clusterIP: None`) | No virtual IP, DNS returns Pod IPs directly | StatefulSets, client-side discovery |

### Q6. Difference between `port`, `targetPort` and `nodePort`?

- `port`: the port the Service itself listens on (ClusterIP:port).
- `targetPort`: the port on the Pod's container where traffic is sent. It can be a number or a named port.
- `nodePort`: the port opened on each node (NodePort/LoadBalancer only).
- Flow: client -> `nodeIP:nodePort` -> `ClusterIP:port` -> `podIP:targetPort`.

## Intermediate

### Q7. What does kube-proxy do?

- It runs on every node and watches Services and EndpointSlices.
- It programs rules so that traffic to a Service ClusterIP is DNAT'ed to one of the backend Pod IPs.
- Modes: `iptables` (default, random selection), `ipvs` (better for thousands of Services), and `nftables` (newer).
- Some CNIs (Cilium) replace kube-proxy entirely with eBPF.
- The ClusterIP is virtual. No interface owns it, so you cannot ping it. Only the Service ports respond.

### Q8. How does Service DNS work? What is CoreDNS?

CoreDNS is the cluster DNS server, running as a Deployment in `kube-system`. kubelet puts its IP into each Pod's `/etc/resolv.conf`.

```
<service>.<namespace>.svc.cluster.local
backend                          # same namespace
backend.prod                     # other namespace
backend.prod.svc.cluster.local   # FQDN
```

- A record of a normal Service resolves to the ClusterIP.
- For a headless Service it resolves to all Pod IPs.
- Pod DNS from a StatefulSet looks like `web-0.nginx.default.svc.cluster.local`.

### Q9. Environment variables vs DNS for service discovery?

- Kubernetes injects `<SVC>_SERVICE_HOST` and `<SVC>_SERVICE_PORT` into Pods, but only for Services that existed when the Pod started.
- If the Service is created later, the Pod needs a restart, so env vars are fragile and order-dependent.
- DNS has no ordering problem and works across namespaces, so it is the recommended way.
- You can disable env injection with `enableServiceLinks: false` in the Pod spec.

### Q10. What is a headless Service and when do you use it?

- Set `clusterIP: None`. There is no virtual IP and no kube-proxy load balancing.
- DNS returns the IPs of all ready Pods, so the client chooses.
- Used with StatefulSets (databases, Kafka) so each Pod has a stable DNS name like `mysql-0.mysql`.
- Also used when the client wants to do its own load balancing (e.g. gRPC).

### Q11. What is an ExternalName Service?

- It maps a Service name to an external DNS name using a CNAME, with no selector and no proxying.
- Example: `db.default.svc` resolves to `mydb.xxxx.rds.amazonaws.com`.
- It lets apps use a stable internal name, so you can later swap RDS for an in-cluster DB without code changes.
- Caveat: it breaks with TLS/Host-header checks if the app expects the original hostname.

```yaml
spec:
  type: ExternalName
  externalName: mydb.xxxx.us-east-1.rds.amazonaws.com
```

### Q12. What are Ingress and an Ingress controller? How are they different from a LoadBalancer Service?

- A LoadBalancer Service is L4, one cloud LB per Service, so it is expensive.
- Ingress is an L7 (HTTP/HTTPS) routing object: host and path rules, TLS termination, with one LB for many Services.
- The Ingress resource is only a set of rules. An Ingress controller (NGINX, AWS Load Balancer Controller, Traefik) watches it and does the actual routing.
- Without a controller installed, an Ingress does nothing.
- On EKS, the AWS Load Balancer Controller creates an ALB for Ingress. Gateway API is the newer, more expressive successor.

```yaml
spec:
  ingressClassName: nginx
  rules:
    - host: app.example.com
      http:
        paths:
          - path: /api
            pathType: Prefix
            backend:
              service: { name: backend, port: { number: 80 } }
```

### Q13. What is a NetworkPolicy?

- It is a firewall for Pods (L3/L4). By default all Pods can talk to all Pods.
- A policy selects Pods with `podSelector` and allows `ingress` and/or `egress` from specific Pods, namespaces or CIDRs.
- Once a Pod is selected by any policy for a direction, everything not explicitly allowed in that direction is denied.
- It is enforced only if the CNI supports it (Calico, Cilium, Antrea). Plain Flannel ignores it, and on EKS you need the VPC CNI network policy feature enabled or Calico/Cilium.

```yaml
spec:
  podSelector: { matchLabels: { app: db } }
  policyTypes: [Ingress]
  ingress:
    - from:
        - podSelector: { matchLabels: { app: backend } }
      ports: [{ port: 5432 }]
```

### Q14. What is a CNI plugin? Name a few.

- CNI (Container Network Interface) is the standard the kubelet/runtime calls to give a Pod its network interface and IP.
- Examples: Calico (routing + NetworkPolicy), Cilium (eBPF, observability, replaces kube-proxy), Flannel (simple overlay, no policy), Weave, AWS VPC CNI (Pods get VPC IPs), Azure CNI.
- Choose based on policy needs, performance, scale and the cloud's native support.
- Nodes stay `NotReady` if no CNI is installed.

## Advanced / Scenario-based

### Q15. A React/Angular frontend runs in the browser. Why can't it call `http://backend` (the Service name)? What is the fix?

- Service DNS names resolve only inside the cluster. The code runs in the user's browser, outside the cluster.
- Fix: put a reverse proxy in front. The frontend's NGINX container (or an Ingress) forwards `/api` to the backend Service.
- The browser then calls a relative path `/api/...`, and no CORS or DNS problem occurs.

```nginx
location /api/ {
    proxy_pass http://backend.default.svc.cluster.local:80/;
}
```

- Server-side rendered apps (Next.js on the server) can call the Service name directly, because that code runs in a Pod.

### Q16. Scenario: A Service is not reachable. How do you debug?

Work from the Service backwards:
1. `kubectl get svc,endpoints,endpointslices -n <ns>`: empty endpoints means the selector does not match Pod labels or Pods are not Ready.
2. `kubectl get pods --show-labels` and compare with `spec.selector`.
3. `kubectl describe pod`: check the readiness probe and the container port vs `targetPort`.
4. Test from a debug Pod: `kubectl run tmp --rm -it --image=nicolaka/netshoot -- bash`, then `curl backend:80`, `nslookup backend`.
5. Bypass the Service: `curl <podIP>:<targetPort>`. If this fails, the app itself is the problem (listening on 127.0.0.1 instead of 0.0.0.0).
6. Check NetworkPolicies, the CoreDNS Pods (`kubectl -n kube-system get pods -l k8s-app=kube-dns`) and kube-proxy logs.
7. For external access, check the type, NodePort/security groups and the Ingress or LB health checks.

### Q17. Scenario: Only the backend should be able to reach the database Pod. How do you enforce that?

- First apply a default-deny ingress policy to the namespace (`podSelector: {}`, no rules).
- Then add an allow policy on `app=db` from `app=backend` on the DB port (see Q13).
- Remember DNS: if you also deny egress, you must allow egress to CoreDNS on UDP/TCP 53.
- Verify with `kubectl exec` from an allowed and a denied Pod, using `nc -zv db 5432`.
- Make sure the CNI really enforces policies, otherwise the objects are silently ignored.

### Q18. Scenario: Pods intermittently fail DNS lookups or lookups are slow. What do you check?

- Check CoreDNS: Pod status, logs, CPU/memory limits and replica count. Scale it up or use NodeLocal DNSCache.
- Pods have `ndots:5`, so a name like `api.example.com` is first tried with several search suffixes. Use a trailing dot (`api.example.com.`) or lower `ndots` through `dnsConfig` for external-heavy workloads.
- Test with `kubectl exec -- nslookup kubernetes.default`.
- Check NetworkPolicy blocking port 53, and conntrack/UDP issues on nodes under load.
- On EKS, check the ENI/VPC DNS throttling limit (1024 packets/sec per ENI), which is another common cause.
