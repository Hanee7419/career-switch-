---
id: 01-01
title: Clients, servers and what really happens when you call an API
minutes: 30
summary: IP addresses, DNS, ports, TCP and TLS — the plumbing under every API call your bot makes, and why your bot only ever needs to make outgoing connections.
keywords: client server ip address dns port tcp tls https nat firewall outbound inbound localhost
---

Every stage of your bot talks to another computer: Telegram's servers, Instagram, an LLM provider, Dropbox. Before learning HTTP and APIs, it helps to know what actually travels across the wire when one program "calls" another. Once you see the plumbing, error messages like `UnknownHostException`, `Connection refused` or `SSLHandshakeException` stop being scary — each one tells you *which pipe* broke.

## Clients and servers

A **server** is a program that waits for requests. A **client** is a program that sends them. The words describe *roles*, not machines: your laptop can be both at once.

- When your bot asks Telegram for new messages, your bot is the **client** and Telegram is the **server**.
- When you later run a small web page on your bot (like a health check), your bot is the **server** and your browser is the **client**.

The rule that matters most for this project: **the client always starts the conversation.** A server can only answer.

## Finding the other computer: IP addresses and DNS

Every machine on the internet is reachable at an **IP address** — like `149.154.167.220` (IPv4) or `2001:67c:4e8:f004::9` (IPv6). Humans don't remember numbers, so we use names like `api.telegram.org`.

**DNS** (the Domain Name System) is the internet's phone book: it turns a name into an IP address. When your Java code connects to `api.telegram.org`, the first thing that happens is a DNS lookup.

```bash
# Ask DNS for the address of Telegram's API server
dig +short api.telegram.org
# or, if dig isn't installed:
getent hosts api.telegram.org
```

If DNS fails — no internet, wrong name, broken resolver — Java throws `java.net.UnknownHostException: api.telegram.org`. Now you know: the problem is the phone book, not Telegram.

> [!analogy] Picture it
> DNS is like looking up "Telegram Office" in your contacts to get the phone number. The IP address is the number. You can't call until you have it.

## Ports: which program on that computer

One computer runs many server programs. A **port** (a number from 1 to 65535) says which one you want. Some well-known ones:

| Port | Usually means |
|---|---|
| 443 | HTTPS (encrypted web and APIs) — almost everything your bot calls |
| 80 | Plain HTTP (unencrypted) |
| 22 | SSH — how you'll log in to your cloud server |
| 8080 | A common choice for a local development web server, like a Spring Boot app |

An address plus a port — `149.154.167.220:443` — identifies one program on one machine. If nothing is listening on that port, you get `Connection refused`.

## TCP: a reliable pipe

Once the client knows the address and port, it opens a **TCP connection**. TCP gives both sides a reliable, ordered stream of bytes: lost packets are re-sent automatically, and data arrives in the order it was sent. Opening a connection takes a short back-and-forth (the "handshake") before any real data moves.

That handshake costs time — tens to hundreds of milliseconds, depending on distance. This is why HTTP clients **reuse connections** for several requests instead of opening a new one each time. Java's `HttpClient` does this for you if you create it once and share it, which is a rule you'll follow in Module 2.

## TLS: the "S" in HTTPS

On top of TCP sits **TLS**, which does two jobs:

1. **Encryption** — nobody on the network between you and the server (the café Wi-Fi, your ISP) can read or change the traffic.
2. **Identity** — the server proves it really is `api.telegram.org` by presenting a **certificate** signed by an authority your operating system trusts.

This is why your bot token and API keys must only ever travel over **HTTPS**. Over plain HTTP, anyone on the path could read the token and take over your bot.

When identity checking fails — an expired certificate, a corporate proxy intercepting traffic, a clock set years wrong — Java throws an `SSLHandshakeException` or a "PKIX path building failed" error. The pipe exists, but trust failed.

## The full trip of one API call

Put together, this is what happens when your bot calls `https://api.telegram.org/bot<token>/getMe`:

```flow
DNS lookup | name → IP -> TCP connect | to port 443 -> TLS handshake | verify certificate, agree keys -> HTTP request | GET /bot…/getMe -> HTTP response | 200 + JSON
```

You can watch every step with one command:

```bash
curl -v https://api.telegram.org 2>&1 | head -30
```

Look for lines like `Trying 149.154.…:443`, `Connected to api.telegram.org`, `SSL connection using TLSv1.3`, `server certificate verification OK`, then `> GET / HTTP/2` (your request) and `< HTTP/2 302` (the answer).

## Outgoing vs incoming connections — the key idea for your bot

Your laptop at home sits behind a Wi-Fi router. The router gives it a **private IP** (like `192.168.1.23`) that only means something inside your home. To the internet, your whole home shares one **public IP**, and the router translates between them (this is called **NAT**).

The consequence:

- **Outgoing** connections from your laptop to the internet just work. The router remembers who asked and routes the reply back.
- **Incoming** connections from the internet to your laptop don't work by default. The router has no idea which device should receive them, and firewalls block them anyway.

This is why Module 4 recommends **long polling** for your bot: your bot *calls out* to Telegram ("any messages?"), so it works from a laptop, a home Linux box, or a cloud VM with every incoming port closed. The alternative, a **webhook**, needs Telegram to *call in* to you, which needs a public address, an open port and a TLS certificate.

> [!bot] In your bot
> Every connection your bot makes — to Telegram, Instagram, the LLM, Dropbox — is outgoing. That means your cloud server can keep **all inbound ports closed except SSH**. Fewer open doors, fewer ways in.

## Special addresses you'll meet

- `localhost` / `127.0.0.1` — "this same machine". A server listening on `127.0.0.1:8080` is reachable only from the machine itself.
- `0.0.0.0` — when a *server* listens on it, it means "accept connections on every network interface".
- Private ranges: `10.x.x.x`, `172.16–31.x.x`, `192.168.x.x` — internal networks only.
- `169.254.169.254` — the "metadata service" inside cloud VMs (Oracle, AWS and others). It hands out details about the VM. Remember this one: in Module 5 you'll make sure your bot can never be tricked into fetching it.

## Reading network errors like a pro

| Error you see | What broke | First thing to check |
|---|---|---|
| `UnknownHostException` | DNS | Internet up? Name spelled right? |
| `ConnectException: Connection refused` | Nothing listening on that port | Is the server running? Right port? |
| `HttpConnectTimeoutException` / connect timed out | Packets dropped on the way | Firewall, offline server, wrong IP |
| `SSLHandshakeException` | TLS trust | System clock, proxy, certificate |
| `HttpTimeoutException` (request timed out) | Server too slow to answer | Raise timeout, or the server is overloaded |

## Try it

1. Run `dig +short api.telegram.org` (install with `sudo apt install dnsutils` if needed). Run it again a few times — do you always get the same IP? Write down what you see.
2. Run `curl -v https://api.telegram.org 2>&1 | head -30` and label each block of output: DNS/connect, TLS, request, response.
3. Run `ip addr` and find your laptop's private IP. Then run `curl -s https://checkip.amazonaws.com` to see your public IP. Note that they differ, and explain why in your notes.
4. Run `curl -v http://localhost:8080`. You should get "Connection refused" — explain in one line exactly what that means.
5. In your notes, write the five-step journey of an API call from memory, then compare it to the flow diagram above.

## Check yourself

**Q:** Your bot logs `java.net.UnknownHostException: api.telegram.org`. Is Telegram down?

**A:** Probably not. That error means the DNS lookup failed — your machine couldn't turn the name into an IP address. Check whether the machine has internet access and working DNS before blaming Telegram.

**Q:** Why can your bot use long polling from a laptop behind home Wi-Fi, but not a webhook?

**A:** Long polling only uses outgoing connections, which the router and NAT handle automatically. A webhook needs Telegram to open an incoming connection to your laptop, which the router won't forward and the firewall blocks unless you set up a public address, port forwarding and HTTPS.

**Q:** What two things does TLS give you?

**A:** Encryption (nobody in between can read or alter the traffic) and server identity (a certificate proves you're really talking to `api.telegram.org`, not an impostor).

**Q:** Why should an HTTP client reuse connections instead of opening a new one for every request?

**A:** Each new connection costs a DNS lookup, a TCP handshake and a TLS handshake before any data moves. Reusing a connection skips all of that, so repeated calls are much faster and lighter on both sides.

## Go deeper

- [MDN: How the web works](https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works) — a gentle, illustrated walk-through.
- [Cloudflare Learning: What is DNS?](https://www.cloudflare.com/learning/dns/what-is-dns/) — DNS in more depth.
- [Cloudflare Learning: What is TLS?](https://www.cloudflare.com/learning/ssl/transport-layer-security-tls/) — how the handshake works.
