# Interview Questions: Kubernetes Networking

Pod networking, Services, DNS, Ingress और NetworkPolicy के आम interview questions, बेसिक definitions से लेकर असली debugging scenarios तक।

## Beginner

### Q1. Kubernetes networking model क्या है?

Kubernetes तीन rules लागू करता है, जिन्हें CNI plugin implement करता है:
- हर Pod को अपना unique IP address मिलता है।
- कोई भी Pod किसी दूसरे Pod तक IP से पहुँच सकता है, बिना NAT के, nodes के पार भी।
- Node के agents (kubelet) उस node के सभी Pods तक पहुँच सकते हैं।

Pod IPs flat और cluster-wide होते हैं। लेकिन ये ephemeral हैं, इसलिए इन्हें कभी hardcode नहीं करते। इसकी जगह Service इस्तेमाल करते हैं।

### Q2. एक ही Pod के containers आपस में कैसे बात करते हैं?

- Pod के सभी containers एक ही network namespace share करते हैं: same IP, same port space।
- वे एक-दूसरे से `localhost:<port>` पर बात करते हैं।
- एक Pod के दो containers एक ही port पर listen नहीं कर सकते (port conflict)।
- अलग Pods के containers `localhost` इस्तेमाल नहीं कर सकते। उन्हें Pod IP या Service चाहिए।

### Q3. अलग nodes के Pods के बीच Pod-to-Pod communication कैसे होता है?

- हर node को एक Pod CIDR मिलता है (जैसे `10.244.1.0/24`) और Pods को उसी में से IP मिलते हैं।
- CNI plugin routes, overlay (VXLAN/IPIP) या native VPC network सेट करता है, ताकि node 1 का Pod A सीधे node 2 के Pod B तक पहुँच सके।
- EKS पर VPC CNI Pods को असली VPC IPs देता है, इसलिए overlay की ज़रूरत नहीं।
- Restart पर Pod IP बदल जाता है, इसलिए Pod-to-Pod calls Service के ज़रिए करो।

### Q4. Service क्या है और हमें इसकी ज़रूरत क्यों है?

Service Pods के group (labels से चुने हुए) को एक stable virtual IP और DNS name देती है, और healthy Pods में traffic load-balance करती है।
- Pods बनते-बिगड़ते रहते हैं, इसलिए उनके IPs बदलते हैं।
- Service ready Pods को EndpointSlices के ज़रिए track करती है।
- जो Pods readiness probe fail करते हैं, उन्हें endpoints से हटा दिया जाता है।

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

### Q5. Service के types कौन से हैं?

| Type | क्या करता है | Typical use |
|------|--------------|-------------|
| ClusterIP (default) | सिर्फ़ cluster के अंदर reachable virtual IP | Internal backend/DB |
| NodePort | हर node पर एक port (30000-32767) खोलता है, ClusterIP के ऊपर | Quick tests, on-prem |
| LoadBalancer | Cloud से external load balancer माँगता है, NodePort के ऊपर | EKS/GKE/AKS पर public apps |
| ExternalName | External hostname का DNS CNAME, कोई proxying नहीं | External DB/API को point करना |
| Headless (`clusterIP: None`) | Virtual IP नहीं, DNS सीधे Pod IPs देता है | StatefulSets, client-side discovery |

### Q6. `port`, `targetPort` और `nodePort` में क्या फ़र्क है?

- `port`: वह port जिस पर Service खुद listen करती है (ClusterIP:port)।
- `targetPort`: Pod के container का port जहाँ traffic भेजा जाता है। Number या named port हो सकता है।
- `nodePort`: हर node पर खुला port (सिर्फ़ NodePort/LoadBalancer में)।
- Flow: client -> `nodeIP:nodePort` -> `ClusterIP:port` -> `podIP:targetPort`।

## Intermediate

### Q7. kube-proxy क्या करता है?

- यह हर node पर चलता है और Services व EndpointSlices को watch करता है।
- यह rules program करता है ताकि Service ClusterIP पर आने वाला traffic किसी एक backend Pod IP पर DNAT हो जाए।
- Modes: `iptables` (default, random selection), `ipvs` (हज़ारों Services के लिए बेहतर), और `nftables` (नया)।
- कुछ CNIs (Cilium) kube-proxy को eBPF से पूरी तरह replace कर देते हैं।
- ClusterIP virtual है। किसी interface के पास यह नहीं होता, इसलिए ping नहीं चलेगा। सिर्फ़ Service ports respond करते हैं।

### Q8. Service DNS कैसे काम करता है? CoreDNS क्या है?

CoreDNS cluster का DNS server है, जो `kube-system` में Deployment की तरह चलता है। kubelet उसका IP हर Pod की `/etc/resolv.conf` में डाल देता है।

```
<service>.<namespace>.svc.cluster.local
backend                          # same namespace
backend.prod                     # other namespace
backend.prod.svc.cluster.local   # FQDN
```

- Normal Service का A record ClusterIP पर resolve होता है।
- Headless Service में यह सभी Pod IPs return करता है।
- StatefulSet का Pod DNS ऐसा दिखता है: `web-0.nginx.default.svc.cluster.local`।

### Q9. Service discovery के लिए environment variables बनाम DNS?

- Kubernetes Pods में `<SVC>_SERVICE_HOST` और `<SVC>_SERVICE_PORT` inject करता है, लेकिन सिर्फ़ उन Services के लिए जो Pod start होने के समय मौजूद थीं।
- अगर Service बाद में बनी, तो Pod restart करना पड़ेगा। इसलिए env vars fragile और order-dependent हैं।
- DNS में ordering की समस्या नहीं है और यह namespaces के पार काम करता है, इसलिए यही recommended है।
- Pod spec में `enableServiceLinks: false` से env injection बंद कर सकते हो।

### Q10. Headless Service क्या है और कब इस्तेमाल करते हैं?

- `clusterIP: None` सेट करो। Virtual IP नहीं होता और kube-proxy load balancing नहीं होती।
- DNS सभी ready Pods के IPs return करता है, तो client खुद चुनता है।
- StatefulSets (databases, Kafka) के साथ इस्तेमाल होता है ताकि हर Pod का stable DNS name हो, जैसे `mysql-0.mysql`।
- जब client अपनी load balancing करना चाहे (जैसे gRPC), तब भी इस्तेमाल होता है।

### Q11. ExternalName Service क्या है?

- यह Service name को external DNS name से CNAME के ज़रिए map करता है। Selector नहीं, proxying नहीं।
- Example: `db.default.svc` resolve होता है `mydb.xxxx.rds.amazonaws.com` पर।
- इससे app को एक stable internal name मिलता है, तो बाद में RDS को in-cluster DB से बदलना हो तो code नहीं बदलना पड़ता।
- Caveat: अगर app original hostname expect करता है, तो TLS/Host-header checks में दिक्कत आती है।

```yaml
spec:
  type: ExternalName
  externalName: mydb.xxxx.us-east-1.rds.amazonaws.com
```

### Q12. Ingress और Ingress controller क्या हैं? LoadBalancer Service से कैसे अलग हैं?

- LoadBalancer Service L4 है, हर Service के लिए एक cloud LB, इसलिए महँगा है।
- Ingress L7 (HTTP/HTTPS) routing object है: host और path rules, TLS termination, एक LB और कई Services।
- Ingress resource सिर्फ़ rules का set है। असली routing Ingress controller (NGINX, AWS Load Balancer Controller, Traefik) करता है, जो इसे watch करता है।
- Controller install नहीं है तो Ingress कुछ नहीं करता।
- EKS पर AWS Load Balancer Controller Ingress के लिए ALB बनाता है। Gateway API नया और ज़्यादा expressive successor है।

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

### Q13. NetworkPolicy क्या है?

- यह Pods के लिए firewall है (L3/L4)। Default में सभी Pods सभी Pods से बात कर सकते हैं।
- Policy `podSelector` से Pods चुनती है और specific Pods, namespaces या CIDRs से `ingress` और/या `egress` allow करती है।
- जैसे ही Pod किसी direction के लिए किसी policy से select होता है, उस direction में जो explicitly allow नहीं है वह सब deny हो जाता है।
- यह तभी enforce होता है जब CNI support करे (Calico, Cilium, Antrea)। Plain Flannel इसे ignore करता है, और EKS पर VPC CNI का network policy feature enable करना पड़ता है या Calico/Cilium चाहिए।

```yaml
spec:
  podSelector: { matchLabels: { app: db } }
  policyTypes: [Ingress]
  ingress:
    - from:
        - podSelector: { matchLabels: { app: backend } }
      ports: [{ port: 5432 }]
```

### Q14. CNI plugin क्या है? कुछ नाम बताओ।

- CNI (Container Network Interface) वह standard है जिसे kubelet/runtime call करता है ताकि Pod को network interface और IP मिले।
- Examples: Calico (routing + NetworkPolicy), Cilium (eBPF, observability, kube-proxy replace), Flannel (simple overlay, policy नहीं), Weave, AWS VPC CNI (Pods को VPC IPs), Azure CNI।
- Policy needs, performance, scale और cloud के native support के हिसाब से चुनो।
- CNI install नहीं है तो nodes `NotReady` रहते हैं।

## Advanced / Scenario-based

### Q15. React/Angular frontend browser में चलता है। वह `http://backend` (Service name) क्यों call नहीं कर सकता? Fix क्या है?

- Service DNS names सिर्फ़ cluster के अंदर resolve होते हैं। Code user के browser में चलता है, जो cluster के बाहर है।
- Fix: आगे एक reverse proxy लगाओ। Frontend का NGINX container (या Ingress) `/api` को backend Service पर forward करता है।
- फिर browser relative path `/api/...` call करता है, और न CORS न DNS की समस्या आती है।

```nginx
location /api/ {
    proxy_pass http://backend.default.svc.cluster.local:80/;
}
```

- Server-side rendered apps (Next.js का server part) Service name सीधे call कर सकते हैं, क्योंकि वह code Pod के अंदर चलता है।

### Q16. Scenario: Service reachable नहीं है। Debug कैसे करोगे?

Service से पीछे की तरफ़ काम करो:
1. `kubectl get svc,endpoints,endpointslices -n <ns>`: endpoints खाली हैं तो selector Pod labels से match नहीं कर रहा या Pods Ready नहीं हैं।
2. `kubectl get pods --show-labels` और `spec.selector` से compare करो।
3. `kubectl describe pod`: readiness probe और container port vs `targetPort` check करो।
4. Debug Pod से test करो: `kubectl run tmp --rm -it --image=nicolaka/netshoot -- bash`, फिर `curl backend:80`, `nslookup backend`।
5. Service को bypass करो: `curl <podIP>:<targetPort>`। यह fail हो तो problem app में है (127.0.0.1 पर listen कर रहा है, 0.0.0.0 पर नहीं)।
6. NetworkPolicies, CoreDNS Pods (`kubectl -n kube-system get pods -l k8s-app=kube-dns`) और kube-proxy logs check करो।
7. External access के लिए type, NodePort/security groups और Ingress या LB health checks देखो।

### Q17. Scenario: Database Pod तक सिर्फ़ backend पहुँच सके। यह कैसे enforce करोगे?

- पहले namespace पर default-deny ingress policy लगाओ (`podSelector: {}`, कोई rule नहीं)।
- फिर `app=db` पर एक allow policy लगाओ, `app=backend` से DB port पर (Q13 देखो)।
- DNS याद रखो: अगर egress भी deny करते हो, तो CoreDNS को UDP/TCP 53 पर egress allow करना पड़ेगा।
- Verify करो: allowed और denied दोनों Pod से `kubectl exec` करके `nc -zv db 5432` चलाओ।
- पक्का करो कि CNI सच में policies enforce करता है, वरना objects चुपचाप ignore हो जाते हैं।

### Q18. Scenario: Pods में DNS lookup कभी-कभी fail हो रहा है या slow है। क्या check करोगे?

- CoreDNS check करो: Pod status, logs, CPU/memory limits और replica count। इसे scale up करो या NodeLocal DNSCache इस्तेमाल करो।
- Pods में `ndots:5` होता है, इसलिए `api.example.com` जैसे name को पहले कई search suffixes के साथ try किया जाता है। Trailing dot (`api.example.com.`) लगाओ, या external-heavy workloads के लिए `dnsConfig` से `ndots` कम करो।
- `kubectl exec -- nslookup kubernetes.default` से test करो।
- Check करो कि NetworkPolicy port 53 block तो नहीं कर रही, और load में nodes पर conntrack/UDP issues।
- EKS पर ENI/VPC DNS throttling limit (1024 packets/sec per ENI) check करो, यह भी एक आम कारण है।
