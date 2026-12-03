# Interview Questions: Kubernetes Networking

Pod networking, Services, DNS, Ingress aur NetworkPolicy ke common interview questions, basic definitions se leke real debugging scenarios tak.

## Beginner

### Q1. Kubernetes networking model kya hai?

Kubernetes teen rules enforce karta hai, jinhe CNI plugin implement karta hai:
- Har Pod ko apna unique IP address milta hai.
- Koi bhi Pod kisi bhi dusre Pod ko IP se reach kar sakta hai, bina NAT ke, nodes ke across bhi.
- Node ke agents (kubelet) us node ke saare Pods tak pahunch sakte hain.

Pod IPs flat aur cluster-wide hote hain. Lekin ye ephemeral hain, isliye inhe kabhi hardcode nahi karte. Uski jagah Service use karte hain.

### Q2. Same Pod ke containers aapas me kaise baat karte hain?

- Pod ke saare containers ek hi network namespace share karte hain: same IP, same port space.
- Wo ek dusre se `localhost:<port>` par baat karte hain.
- Ek Pod ke do containers same port par listen nahi kar sakte (port conflict).
- Alag Pods ke containers `localhost` use nahi kar sakte. Unhe Pod IP ya Service chahiye.

### Q3. Alag nodes ke Pods ke beech Pod-to-Pod communication kaise hota hai?

- Har node ko ek Pod CIDR milta hai (jaise `10.244.1.0/24`) aur Pods ko usi me se IP milte hain.
- CNI plugin routes, overlay (VXLAN/IPIP) ya native VPC network set karta hai, taaki node 1 ka Pod A seedha node 2 ke Pod B tak pahunch sake.
- EKS par VPC CNI Pods ko real VPC IPs deta hai, isliye overlay ki zarurat nahi.
- Restart par Pod IP badal jaata hai, isliye Pod-to-Pod calls Service ke through karo.

### Q4. Service kya hai aur hume kyu chahiye?

Service Pods ke group (labels se select kiye hue) ko ek stable virtual IP aur DNS name deti hai, aur healthy Pods me traffic load-balance karti hai.
- Pods banate-bigadte rehte hain, isliye unke IPs change hote hain.
- Service ready Pods ko EndpointSlices ke through track karti hai.
- Jo Pods readiness probe fail karte hain, wo endpoints se hata diye jaate hain.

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

### Q5. Service ke types kaun se hain?

| Type | Kya karta hai | Typical use |
|------|---------------|-------------|
| ClusterIP (default) | Sirf cluster ke andar reachable virtual IP | Internal backend/DB |
| NodePort | Har node par ek port (30000-32767) kholta hai, ClusterIP ke upar | Quick tests, on-prem |
| LoadBalancer | Cloud se external load balancer maangta hai, NodePort ke upar | EKS/GKE/AKS par public apps |
| ExternalName | External hostname ka DNS CNAME, koi proxying nahi | External DB/API ko point karna |
| Headless (`clusterIP: None`) | Virtual IP nahi, DNS seedha Pod IPs deta hai | StatefulSets, client-side discovery |

### Q6. `port`, `targetPort` aur `nodePort` me kya difference hai?

- `port`: wo port jis par Service khud listen karti hai (ClusterIP:port).
- `targetPort`: Pod ke container ka port jahan traffic bheja jaata hai. Number ya named port ho sakta hai.
- `nodePort`: har node par khula port (sirf NodePort/LoadBalancer me).
- Flow: client -> `nodeIP:nodePort` -> `ClusterIP:port` -> `podIP:targetPort`.

## Intermediate

### Q7. kube-proxy kya karta hai?

- Ye har node par chalta hai aur Services aur EndpointSlices ko watch karta hai.
- Ye rules program karta hai taaki Service ClusterIP par aane wala traffic kisi ek backend Pod IP par DNAT ho jaye.
- Modes: `iptables` (default, random selection), `ipvs` (hazaaron Services ke liye better), aur `nftables` (naya).
- Kuch CNIs (Cilium) kube-proxy ko eBPF se poori tarah replace kar dete hain.
- ClusterIP virtual hai. Kisi interface ke paas ye nahi hota, isliye ping nahi chalega. Sirf Service ports respond karte hain.

### Q8. Service DNS kaise kaam karta hai? CoreDNS kya hai?

CoreDNS cluster ka DNS server hai, jo `kube-system` me Deployment ki tarah chalta hai. kubelet uska IP har Pod ke `/etc/resolv.conf` me daal deta hai.

```
<service>.<namespace>.svc.cluster.local
backend                          # same namespace
backend.prod                     # other namespace
backend.prod.svc.cluster.local   # FQDN
```

- Normal Service ka A record ClusterIP par resolve hota hai.
- Headless Service me ye saare Pod IPs return karta hai.
- StatefulSet ka Pod DNS aisa dikhta hai: `web-0.nginx.default.svc.cluster.local`.

### Q9. Service discovery ke liye environment variables vs DNS?

- Kubernetes Pods me `<SVC>_SERVICE_HOST` aur `<SVC>_SERVICE_PORT` inject karta hai, lekin sirf un Services ke liye jo Pod start hone ke time exist karti thi.
- Agar Service baad me bani, to Pod restart karna padega. Isliye env vars fragile aur order-dependent hain.
- DNS me ordering ki problem nahi hai aur ye namespaces ke across kaam karta hai, isliye recommended yehi hai.
- Pod spec me `enableServiceLinks: false` se env injection band kar sakte ho.

### Q10. Headless Service kya hai aur kab use karte hain?

- `clusterIP: None` set karo. Virtual IP nahi hota aur kube-proxy load balancing nahi hoti.
- DNS saare ready Pods ke IPs return karta hai, to client khud choose karta hai.
- StatefulSets (databases, Kafka) ke saath use hota hai taaki har Pod ka stable DNS name ho, jaise `mysql-0.mysql`.
- Jab client apni load balancing karna chahta hai (jaise gRPC), tab bhi use hota hai.

### Q11. ExternalName Service kya hai?

- Ye Service name ko external DNS name se CNAME ke through map karta hai. Selector nahi, proxying nahi.
- Example: `db.default.svc` resolve hota hai `mydb.xxxx.rds.amazonaws.com` par.
- Isse app ko ek stable internal name milta hai, to baad me RDS ko in-cluster DB se swap karna ho to code change nahi karna padta.
- Caveat: agar app original hostname expect karta hai, to TLS/Host-header checks me issue aata hai.

```yaml
spec:
  type: ExternalName
  externalName: mydb.xxxx.us-east-1.rds.amazonaws.com
```

### Q12. Ingress aur Ingress controller kya hain? LoadBalancer Service se kaise alag hain?

- LoadBalancer Service L4 hai, har Service ke liye ek cloud LB, to costly hai.
- Ingress L7 (HTTP/HTTPS) routing object hai: host aur path rules, TLS termination, ek LB aur kai Services.
- Ingress resource sirf rules ka set hai. Asli routing Ingress controller (NGINX, AWS Load Balancer Controller, Traefik) karta hai, jo isse watch karta hai.
- Controller install nahi hai to Ingress kuch nahi karta.
- EKS par AWS Load Balancer Controller Ingress ke liye ALB banata hai. Gateway API naya aur zyada expressive successor hai.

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

### Q13. NetworkPolicy kya hai?

- Ye Pods ke liye firewall hai (L3/L4). Default me saare Pods saare Pods se baat kar sakte hain.
- Policy `podSelector` se Pods select karti hai aur specific Pods, namespaces ya CIDRs se `ingress` aur/ya `egress` allow karti hai.
- Jaise hi Pod kisi direction ke liye kisi policy se select hota hai, us direction me jo explicitly allow nahi hai wo sab deny ho jaata hai.
- Ye tabhi enforce hota hai jab CNI support kare (Calico, Cilium, Antrea). Plain Flannel ise ignore karta hai, aur EKS par VPC CNI ka network policy feature enable karna padta hai ya Calico/Cilium chahiye.

```yaml
spec:
  podSelector: { matchLabels: { app: db } }
  policyTypes: [Ingress]
  ingress:
    - from:
        - podSelector: { matchLabels: { app: backend } }
      ports: [{ port: 5432 }]
```

### Q14. CNI plugin kya hai? Kuch naam batao.

- CNI (Container Network Interface) wo standard hai jise kubelet/runtime call karta hai taaki Pod ko network interface aur IP mile.
- Examples: Calico (routing + NetworkPolicy), Cilium (eBPF, observability, kube-proxy replace), Flannel (simple overlay, policy nahi), Weave, AWS VPC CNI (Pods ko VPC IPs), Azure CNI.
- Policy needs, performance, scale aur cloud ke native support ke hisaab se choose karo.
- CNI install nahi hai to nodes `NotReady` rehte hain.

## Advanced / Scenario-based

### Q15. React/Angular frontend browser me chalta hai. Wo `http://backend` (Service name) kyu call nahi kar sakta? Fix kya hai?

- Service DNS names sirf cluster ke andar resolve hote hain. Code user ke browser me chalta hai, jo cluster ke bahar hai.
- Fix: aage ek reverse proxy lagao. Frontend ka NGINX container (ya Ingress) `/api` ko backend Service par forward karta hai.
- Phir browser relative path `/api/...` call karta hai, aur na CORS na DNS ki problem aati hai.

```nginx
location /api/ {
    proxy_pass http://backend.default.svc.cluster.local:80/;
}
```

- Server-side rendered apps (Next.js ka server part) Service name seedha call kar sakte hain, kyunki wo code Pod ke andar chalta hai.

### Q16. Scenario: Service reachable nahi hai. Debug kaise karoge?

Service se peeche ki taraf kaam karo:
1. `kubectl get svc,endpoints,endpointslices -n <ns>`: endpoints khaali hain to selector Pod labels se match nahi kar raha ya Pods Ready nahi hain.
2. `kubectl get pods --show-labels` aur `spec.selector` se compare karo.
3. `kubectl describe pod`: readiness probe aur container port vs `targetPort` check karo.
4. Debug Pod se test karo: `kubectl run tmp --rm -it --image=nicolaka/netshoot -- bash`, phir `curl backend:80`, `nslookup backend`.
5. Service ko bypass karo: `curl <podIP>:<targetPort>`. Ye fail ho to problem app me hai (127.0.0.1 par listen kar raha hai, 0.0.0.0 par nahi).
6. NetworkPolicies, CoreDNS Pods (`kubectl -n kube-system get pods -l k8s-app=kube-dns`) aur kube-proxy logs check karo.
7. External access ke liye type, NodePort/security groups aur Ingress ya LB health checks dekho.

### Q17. Scenario: Database Pod tak sirf backend pahunch sake. Ye kaise enforce karoge?

- Pehle namespace par default-deny ingress policy lagao (`podSelector: {}`, koi rule nahi).
- Phir `app=db` par ek allow policy lagao, `app=backend` se DB port par (Q13 dekho).
- DNS yaad rakho: agar egress bhi deny karte ho, to CoreDNS ko UDP/TCP 53 par egress allow karna padega.
- Verify karo: allowed aur denied dono Pod se `kubectl exec` karke `nc -zv db 5432` chalao.
- Pakka karo ki CNI sach me policies enforce karta hai, warna objects chupchaap ignore ho jaate hain.

### Q18. Scenario: Pods me DNS lookup kabhi-kabhi fail ho raha hai ya slow hai. Kya check karoge?

- CoreDNS check karo: Pod status, logs, CPU/memory limits aur replica count. Isse scale up karo ya NodeLocal DNSCache use karo.
- Pods me `ndots:5` hota hai, isliye `api.example.com` jaise name ko pehle kai search suffixes ke saath try kiya jaata hai. Trailing dot (`api.example.com.`) lagao, ya external-heavy workloads ke liye `dnsConfig` se `ndots` kam karo.
- `kubectl exec -- nslookup kubernetes.default` se test karo.
- Check karo ki NetworkPolicy port 53 block to nahi kar rahi, aur load me nodes par conntrack/UDP issues.
- EKS par ENI/VPC DNS throttling limit (1024 packets/sec per ENI) check karo, ye bhi ek common reason hai.
