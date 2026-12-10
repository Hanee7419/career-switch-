---
id: 10-07
title: "Every choice on Oracle's Create instance screen, explained"
minutes: 60
summary: A field-by-field walk through Oracle Cloud's Create instance form — compartment, availability and fault domains, capacity type, image, shape and OCPUs, the metadata service, cloud-init, maintenance settings, Oracle Cloud Agent, shielded instances, VCNs and subnets, public IPs, security lists, SSH keys and the boot volume — what each choice means, what suits an always-on bot, and how to read back what you actually picked.
keywords: oci create instance basic information placement compartment root tenancy availability domain fault domain capacity type on-demand preemptible capacity reservation dedicated host image oracle linux ubuntu minimal aarch64 image build shape ampere a1 flex ocpu vcpu smt memory network bandwidth burstable dynamic resource vm always free trial 1500 ocpu hours 744 hours imds imdsv2 authorization header 169.254.169.254 cloud-init user data live migration restore lifecycle state oracle cloud agent plugins run command monitoring shielded instance secure boot measured boot tpm confidential computing vcn subnet cidr private ip public ip ephemeral reserved nat internet gateway route table security list stateful nsg dns hostname oraclevcn paravirtualized sr-iov ssh key rsa ed25519 boot volume 47 gb vpu balanced in-transit encryption customer-managed key block volume save as stack work request instance details terminate preserve boot volume ufw
---

Creating the Oracle VM took a few minutes, but the form behind it asks around forty questions. Most defaults are sensible. A handful decide whether the VM is **free**, whether you can **log in**, and how much **work** it is to look after later.

This lesson goes through the form in the order Oracle shows it and explains every option in plain words: what it does, what suits an always-on bot, and what the alternatives are for. The second half shows how to find out what **you** actually picked — on the instance's page and from inside the VM — and which choices you can still change.

> [!info] Two layouts of the same form
> Oracle's current console shows **Create instance** as five steps: **Basic information → Security → Networking → Storage → Review**. Older layouts put the same fields on one long page, sometimes in a different order. The names below follow the current console. If a label on your screen is worded slightly differently, the meaning is the same — Oracle redesigns pages now and then, so trust your screen over any screenshot.

## The big picture: what one click on Create makes

**Create** doesn't make one thing. It makes (or connects to) several resources that work together:

```flow
Compartment | the folder that holds it all -> VCN and subnet | your private network -> VNIC | network card with private and public IP -> Instance | the VM on a physical server -> Boot volume | its disk, copied from the image
```

| Resource | What it is | Where to find it |
|---|---|---|
| **Instance** | The virtual machine itself: CPU and memory on one of Oracle's physical servers | Compute → Instances |
| **Boot volume** | The VM's disk — a volume created from the image you picked, attached over Oracle's network. It's a separate resource and can outlive the VM | Instance page → Storage |
| **VNIC** | The VM's virtual network card, holding its private IP and (optionally) a public IP | Instance page → Networking |
| **VCN and subnet** | Your private network inside Oracle's cloud — new or existing, depending on what you chose | Networking → Virtual cloud networks |

Keep this picture in mind. Many "why" questions below are really "which of these resources does this setting belong to?"

## Step 1 — Basic information

### Name

A label for you. It doesn't have to be unique, because Oracle identifies everything by an **OCID** (Oracle Cloud ID) — a long string such as `ocid1.instance.oc1.ap-mumbai-1.an…`. You can rename the instance at any time. A clear name like `reelsbot` is all you need.

### Compartment

Compartments are **folders for cloud resources**. They keep things organised and control who may touch what. Every account starts with one: the **root compartment**, named after your tenancy (your account) and marked "(root)". Companies create compartments per project or environment.

For a personal bot, root is fine. If you like tidiness, create a `reelsbot` compartment (Identity & Security → Compartments) and keep the VM, network and volumes in it. Resources can be moved between compartments later.

> [!tip] "Where did my VM go?"
> List pages show **one compartment at a time**. If a resource seems to have vanished, check the compartment picker on the list page before anything else.

### Placement: availability domain

A **region** — for example India West (Mumbai), `ap-mumbai-1` — contains one or more **availability domains (ADs)**: separate data centres with their own power and cooling. Most regions, including **Mumbai and Hyderabad**, have **one** AD. A few of the oldest (Ashburn, Phoenix, Frankfurt, London) have three.

An AD's name looks like `Abcd:AP-MUMBAI-1-AD-1`. The short prefix is specific to your account, so tutorials show different ones. In a one-AD region there's nothing to choose. In a three-AD region, free Arm capacity can differ between ADs, which is why "try another AD" helps with *Out of host capacity* (lesson 10-06). A VM and the disks attached to it must be in the same AD, and a VM can't be moved to another AD later.

### Placement: capacity type

Hidden under **Show advanced options**:

| Option | What it means | For the bot? |
|---|---|---|
| **On-demand capacity** (default) | A normal VM on a shared host. It runs until *you* stop it | ✅ Yes |
| **Preemptible capacity** | Half price on paid usage, but Oracle can **terminate** it at short notice when it needs the capacity back. You can't stop, start or reboot it, and it can never become on-demand | ❌ The bot would vanish without warning |
| **Capacity reservation** | Uses capacity you reserved (and pay for) in advance | ❌ Paid feature |
| **Dedicated host** | Runs on a physical server used only by you | ❌ Paid |
| **Compute cluster** | Places the VM in an ultra-fast network cluster for high-performance computing (HPC) | ❌ Not relevant |

### Placement: fault domain

Each AD is split into **three fault domains**: groups of hardware (racks, power, network switches) that fail and get maintained independently. If you ran *two* copies of something important, you'd put them in different fault domains so a single hardware fault can't take both down. With one bot VM it makes no difference — leave **Let Oracle choose the best fault domain**. It can be changed after creation.

You might also see **Cluster placement group**. It appears only on some accounts and is for high-performance computing; ignore it.

### Image

The **image** is the template for the boot disk: an operating system plus Oracle's adjustments for its cloud (drivers, cloud-init, the Oracle Cloud Agent, firewall rules). The current console **defaults to Oracle Linux**. This course uses **Canonical Ubuntu 24.04** (lesson 10-06). Both are free and solid, but they behave differently, and every later lesson assumes Ubuntu:

| | Canonical Ubuntu | Oracle Linux |
|---|---|---|
| Login user | `ubuntu` | `opc` |
| Installing packages | `apt` | `dnf` |
| Firewall inside the VM | iptables rules saved in `/etc/iptables/rules.v4` | `firewalld` (`firewall-cmd`) |
| Matches this course's commands | Yes | Mostly not — commands need translating |

Other things you may have noticed in the image picker:

- **`aarch64` in the name** (for example `Canonical-Ubuntu-24.04-aarch64-<date>-<n>`) marks the build for **Arm** processors. Ampere A1 is Arm, so it needs an aarch64 image. With an A1 shape selected, the console uses the Arm build of the image you pick, and it won't let you combine an Arm shape with an x86-only image.
- The **image build** (the date in the name) is when that image was produced. The console offers the latest build by default; a newer build just means fewer updates to install on first boot. After that, keeping the OS updated is your job (`sudo apt update && sudo apt upgrade`).
- **Minimal Ubuntu** is a slimmer variant for automated fleets. Oracle's documentation says to use the regular Ubuntu image, not Minimal, on Arm shapes.
- **Always Free-eligible** labels images and shapes that the free tier covers.
- **Marketplace**, **Community images** and **My images** (your own saved images and boot volumes) aren't needed here.

> [!mistake] Picked Oracle Linux by accident?
> Nothing is broken; it's a different dialect. While the VM is still empty, the simplest fix is to **terminate it and create a new one with Ubuntu** — about ten minutes. When terminating, tick **Permanently delete the attached boot volume**, or the old disk is kept and keeps using roughly 47 GB of your 200 GB of free storage.

### Shape

The **shape** is the size of the hardware. The picker groups shapes by **instance type** — virtual machine, or bare metal (a whole physical server, never free) — and by **shape series**: **AMD**, **Intel**, **Ampere** (Arm) and **Specialty and previous generation**. The console's default shape is an AMD VM, **not** the free one, which makes this the setting most worth double-checking.

Reading the name `VM.Standard.A1.Flex`:

| Part | Meaning |
|---|---|
| `VM` | A virtual machine: a slice of a physical server |
| `Standard` | General-purpose (not GPU, not packed with local disks) |
| `A1` | Ampere's first-generation Arm processor (Ampere Altra) |
| `Flex` | Flexible: you choose the number of OCPUs and the amount of memory |

**OCPU vs vCPU.** Oracle counts CPU in **OCPUs**, which correspond to physical cores. On x86 (AMD and Intel), each core runs two threads at once (simultaneous multithreading), so **1 OCPU = 2 vCPUs** — two "CPUs" as Linux counts them. Ampere A1 cores run one thread each, so **1 OCPU = 1 vCPU**. A 2-OCPU A1 VM shows **2** in `nproc`, and each is a whole core rather than half of one.

**Memory** on A1 can be set from 1 GB up to 64 GB per OCPU. **Network bandwidth** isn't a setting: it grows with the OCPU count, and the console shows it next to the sliders.

**Why exactly 2 OCPUs and 12 GB?** The free allowance (lesson 10-06) is counted in hours per month:

```text
The longest month has 31 days × 24 hours = 744 hours.

OCPUs:   2 OCPUs × 744 h = 1,488 OCPU-hours   ≤ 1,500 free   ✓
Memory:  12 GB   × 744 h = 8,928 GB-hours     ≤ 9,000 free   ✓

One more OCPU:  3 × 744 h = 2,232 OCPU-hours  → over the allowance
```

So 2 OCPUs and 12 GB is the largest A1 setup that can run **all month** for free. Oracle lets you split it — for example two VMs of 1 OCPU each — as long as the totals stay within the allowance.

> [!danger] Bigger than 2 OCPUs / 12 GB? It works now and breaks later
> New accounts get a 30-day free trial with credits, so a bigger A1 VM (many older guides say 4 OCPUs / 24 GB) — or any non-free shape — runs happily at first, quietly using the credits. When the trial ends, Oracle reclaims paid resources, and if your A1 instances add up to more than the Always Free amount, **all** of them are disabled and then deleted after 30 days, unless the account is upgraded. Check now: total A1 OCPUs ≤ 2 and memory ≤ 12 GB.

The other Always Free shape, **VM.Standard.E2.1.Micro** (AMD, ⅛ of an OCPU, 1 GB of memory, up to two VMs), is far too small for a JVM plus Whisper.

Options you might have seen in the shape panel, none of which apply to A1:

- **Burstable**, with a *baseline utilization per OCPU*: on some x86 Flex shapes, a cheaper VM guaranteed only a fraction of each core, allowed to burst above it.
- **Enable simultaneous multithreading (SMT)**, under advanced OCPU options: x86 only — A1 has no SMT to switch off.
- **Extended memory**: more memory than the usual ratio, on some x86 shapes.
- **Static / Dynamic** resource management: Oracle introduced *Dynamic Resource VMs* in October 2026. Oracle shares physical CPU and memory more flexibly in exchange for a 10% discount, initially only on AMD E6 shapes. Static, the normal behaviour, is what you want.

> [!warning] Shape is the first thing to check
> Open your instance and look at **Shape**. If it says anything other than `VM.Standard.A1.Flex` (or `VM.Standard.E2.1.Micro`) — for example `VM.Standard.E5.Flex` — it isn't free. An x86 VM can't be switched to Arm, because the disk holds an x86 operating system. Terminate it (ticking *Permanently delete the attached boot volume*) and create a new A1 VM.

### Advanced options: Management

**Instance metadata service (IMDS).** Inside every VM there's a special address, `169.254.169.254`, that answers "who am I?" questions: the instance's OCID, region and shape, the SSH public keys you supplied, and any start-up script. On first boot, **cloud-init** reads your public key from here and writes it into `~/.ssh/authorized_keys` — that's how your key gets onto the machine.

There are two versions of the service. **Version 2** requires every request to carry the header `Authorization: Bearer Oracle`. That blocks a classic attack in which an app is tricked into fetching a URL of the attacker's choosing (*server-side request forgery*) and leaks the metadata — the attacker usually can't add headers. Ticking **Require an authorization header** turns version 1 off ("Version 2 only").

Oracle's documentation lists Oracle Linux images as supporting version 2 and warns that turning version 1 off on an image that doesn't support it can leave you **unable to connect**, because the image's tools may fail to fetch your SSH key. Ubuntu isn't on that list, so on Ubuntu leave the box **unticked** (the default) unless you've tested it. If you ticked it and can log in, it's working and there's nothing to undo. You can change it later on the instance page (Instance metadata service → Edit).

**Initialization script.** A *cloud-init* script that runs **once, on first boot**. For example:

```yaml
#cloud-config
package_update: true
package_upgrade: true
packages:
  - ffmpeg
  - tesseract-ocr
```

It can be up to 32,000 bytes (together with other metadata) and mustn't reboot the machine; its output goes to `/var/log/cloud-init-output.log`. You probably left it empty, which is fine: this course installs everything with `provision.sh` over SSH (lesson 10-03), which you can rerun and debug. A first-boot script runs only once.

**Tagging** adds key–value labels (such as `project=reelsbot`) for searching and cost reports. **Security attributes** belong to Zero Trust Packet Routing, an advanced network-policy feature. Skip both.

### Advanced options: Availability configuration

Now and then Oracle needs to do maintenance on the physical server under your VM. These settings decide what happens to it:

- **Live migration**: *Let Oracle Cloud Infrastructure choose the best migration option* (the default); *Use live migration if possible* (move the running VM to another server with only a brief pause, falling back to a reboot on the new server if that fails); or *Send maintenance notification* (you're told in advance and can reboot it yourself before the due date). Keep the default — your systemd service (lesson 10-05) starts the bot again after any reboot.
- **Restore instance lifecycle state after infrastructure maintenance**, ticked by default: if the VM was running before maintenance, it's started again afterwards. **Keep it ticked.** Without it, a maintenance event could leave the bot stopped, and you'd only notice when notes stopped arriving.

### Advanced options: Oracle Cloud Agent

The **Oracle Cloud Agent** is a small program on the VM that runs optional **plugins**. The current console pre-selects four of them. The ones you're most likely to see:

| Plugin | What it does | Keep it? |
|---|---|---|
| **Compute Instance Monitoring** | Sends CPU, memory, disk and network figures that draw the graphs on the instance's Monitoring tab | ✅ Yes |
| **Compute Instance Run Command** | Runs a script on the VM from the console, without SSH — a lifeline if you ever lock yourself out | ✅ Yes |
| **Custom Logs Monitoring** | Sends your app's log files to OCI Logging. **Not supported on A1** — you'll use `journalctl` (lesson 10-05) | – |
| **Cloud Guard Workload Protection** | Feeds Oracle's Cloud Guard security service | Optional, harmless |
| **Bastion** | SSH into VMs that have **no** public IP, through Oracle's Bastion service | ❌ You have a public IP |
| **OS Management Hub Agent** | Patches the OS from the console | ❌ You'll use `apt` |
| Vulnerability Scanning, Block Volume Management, Management Agent and others | Enterprise extras | ❌ |

The agent uses a little memory and CPU, which is negligible on a 12 GB VM. Plugins can be switched on or off later on the instance page.

## Step 2 — Security

Two switches. On A1 both are greyed out, but here's what they would do:

- **Shielded instance** protects the boot process with three features. **Secure Boot** lets the firmware start only a bootloader and kernel that carry a trusted signature. **Measured Boot** records a fingerprint of each boot component and compares it with the first ("golden") boot. The **TPM** (Trusted Platform Module, a tamper-resistant chip — virtual on a VM) stores those fingerprints. Shielded instances are supported on certain AMD and Intel shapes, not on Ampere A1. Their trade-offs: after launch only the name can be changed, and they can't be live-migrated.
- **Confidential computing** keeps the VM's memory encrypted even while in use, using AMD processor features — so AMD shapes only.

A VM can be shielded or confidential, not both. For a personal bot neither matters much: key-only SSH, as few open ports as possible and regular updates do far more for you.

## Step 3 — Networking

This step has the most jargon, so start with the path an SSH connection takes to reach your VM:

```flow
Internet -> Internet gateway | the VCN's door -> Security list | cloud firewall for the subnet -> VNIC | private IP, public IP mapped onto it -> iptables | the VM's own firewall -> sshd | SSH server, port 22
```

### VCN and subnet

A **VCN** (virtual cloud network) is your own private network inside Oracle's cloud. Its address range is written in **CIDR** notation, for example `10.0.0.0/16`. The `/16` means the first 16 of the address's 32 bits are fixed, leaving 2¹⁶ = 65,536 addresses (`10.0.0.0` to `10.0.255.255`). Ranges starting with `10.`, `172.16.`–`172.31.` and `192.168.` are **private**: they're never routed on the public internet, so millions of networks reuse them without clashing.

A **subnet** is a slice of the VCN, for example `10.0.0.0/24` — 256 addresses, of which Oracle keeps 3 for the network address, the gateway and broadcast. A **public subnet** may give its VMs public IP addresses; a **private subnet** never can. A subnet's range can't be changed after it's created.

### What you chose under Primary network

This decides which network pieces exist now:

- **Select existing virtual cloud network** — the network was made beforehand, for example with Oracle's **Create VCN with Internet Connectivity** wizard (the one Oracle's free-tier tutorial uses). That wizard creates the VCN, a public and a private subnet, an **internet gateway**, a NAT gateway, a service gateway, and route tables and security lists to match.
- **Create new virtual cloud network** — the form creates a VCN and a public subnet for you. Oracle's documentation notes that a new instance may still need extra pieces before it can reach the internet or accept connections from it: an **internet gateway**, a **route rule** pointing to it, and a **security rule**.
- **Enter subnet OCID** — for when you know the exact subnet's ID.

> [!tip] SSH to a brand-new VM just times out?
> Check that the subnet can reach the internet. The instance page's **Networking** tab has a quick action, **Connect public subnet to internet**, which adds the internet gateway, the route rule and a security rule for you. If SSH already works, your network has all three.

### Internet gateway and route table

The **internet gateway** is the VCN's door to the internet. A **route table** tells a subnet where to send traffic; the rule `0.0.0.0/0 → internet gateway` means "anything not inside the VCN goes out through the door". `0.0.0.0/0` is CIDR for "every address". Without that rule, even a VM with a public IP can't be reached and can't reach Telegram.

### Primary VNIC IP addresses

- **Private IPv4** — assigned automatically from the subnet (for example `10.0.0.57`). It's the VM's address inside the VCN and stays with it.
- **Automatically assign public IPv4 address** — gives the VNIC an **ephemeral public IP**. The surprising part: the public IP is **not configured inside the VM**. Oracle's network translates (NAT) between the public and the private address, so `ip addr` on the VM only ever shows `10.0.0.57`. That's normal.
- **IPv6** — only if the VCN and subnet have IPv6 turned on. Not needed.

| | Ephemeral public IP | Reserved public IP |
|---|---|---|
| Created | Automatically, when you tick the box | By you (Networking → IP management) |
| When the VM is stopped | Kept | Kept |
| When the VM is terminated | Released for good | Stays yours and can move to another VM |
| Good for | A bot that only makes outgoing connections | A server that a domain name points at (webhooks) |

You can't turn an ephemeral IP into a reserved one *with the same address* — switching means a new address. For the bot, ephemeral is fine.

### Advanced networking options

- **Use network security groups (NSGs)** — firewall rules attached to individual VNICs instead of a whole subnet. Useful in bigger setups; not needed here.
- **DNS record** and **hostname** — give the VM a private DNS name such as `reelsbot.<subnet>.<vcn>.oraclevcn.com`. It only resolves inside the VCN; it isn't a public web address.
- **Launch options** — the networking type. **Paravirtualized** (the default for A1) uses generic virtual network drivers and supports live migration. **Hardware-assisted (SR-IOV)** hands the VM a slice of the physical network card for lower latency, for demanding workloads. Keep the default.

### What the default security list allows

The **security list** is the cloud-level firewall for a subnet. The default one starts with these **stateful** rules:

| Direction | From / to | Traffic | Why |
|---|---|---|---|
| In | `0.0.0.0/0` (anywhere) | TCP port 22 | SSH |
| In | `0.0.0.0/0` | ICMP type 3, code 4 | "Packet too big" messages, so connections can adjust their packet size (path MTU discovery) |
| In | Your VCN's range | ICMP type 3 | Error messages between machines inside the VCN |
| Out | `0.0.0.0/0` | Everything | The VM may connect anywhere |

**Stateful** means the firewall remembers connections: replies to traffic that started from inside are let back in automatically. That's why the bot can call Telegram, Instagram, Dropbox and the LLM even though no inbound rule mentions them — those connections all start from the VM. Ping is ICMP type 8, which isn't in the list, so a failing `ping` to your VM is expected.

Could you allow port 22 only from your home IP? You could, but home and mobile connections change address from time to time, and one day you'd lock yourself out. Key-only SSH (lesson 10-04) already makes an open port 22 reasonable for a personal server.

### The VM's own firewall: two rules from Oracle

Lesson 10-06 introduced the second firewall, *inside* the VM. Oracle's image documentation adds two rules of its own that matter if you ever change it:

1. **Don't use UFW** (Ubuntu's "uncomplicated firewall") on Oracle's Ubuntu images. Oracle warns that editing rules with UFW can stop the instance from **booting**. Edit `/etc/iptables/rules.v4` or use `iptables` instead.
2. **Don't delete Oracle's rules for the `169.254.x.x` addresses.** The boot disk is attached over the network (iSCSI, at addresses such as `169.254.0.2`), and these rules make sure only `root` can talk to those endpoints. Remove them and ordinary users on the VM could reach its disk.

### Add SSH keys

The last part of this step:

| Option | What happens | Afterwards |
|---|---|---|
| **Generate a key pair for me** | Oracle generates an **RSA** key pair and offers the private key for download (the public key too). Oracle keeps **no** copy of the private key | Move the downloaded key into `~/.ssh/`, run `chmod 600` on it and use it with `ssh -i`. Lose it and you can't log in |
| **Upload public key file (.pub)** / **Paste public key** | You supply the public half of a key you made yourself — the course's ed25519 key from lesson 10-04 | Log in with your existing private key |
| **No SSH keys** | No key is installed | You can't log in over SSH; recreating the VM is the easy fix |

Oracle's platform images accept RSA, ECDSA and Ed25519 keys. Never paste a **private** key into this box: the form rejects it, and a private key should never leave your laptop anyway. The login user is `ubuntu` on Ubuntu (`opc` on Oracle Linux), and logging in as `root` is disabled.

After creation, the form can't add more keys. You add them yourself by appending a public key to `~/.ssh/authorized_keys` on the VM (or with `ssh-copy-id` from a machine that can already log in).

## Step 4 — Storage

### Boot volume

The **boot volume** is the VM's disk: a volume created from the image and attached to the VM over Oracle's network. Because it's a separate resource, it can outlive the VM.

- **Size.** Linux images come with a default of roughly 47 GB (Oracle's own Always Free page says 47 GB in one place and 50 GB in another). **Specify a custom boot volume size** lets you choose 50 GB or more, as long as it's larger than the image's default. The free 200 GB covers boot and block volumes **together**, so one default VM uses about a quarter of it. The bot needs little disk — its database and temporary media files are small, and the vault lives in Dropbox — so the default is fine.
- If you did pick a bigger size, check `df -h /` on the VM. Ubuntu normally grows its root partition to fill the disk on boot; on Oracle Linux you'd run `sudo /usr/libexec/oci-growfs -y`.
- **Volume performance**, in **VPUs** (volume performance units) per GB: *Balanced* (10, the default), *Higher performance* (20) and *Ultra high performance* (30–120); *Lower cost* (0) exists only for extra block volumes. More VPUs — and bigger volumes — mean more reads and writes per second. Keep Balanced: higher levels are billed per VPU on paid usage, and a bot won't notice the difference.
- **Use in-transit encryption** — encrypts the data travelling between the VM and its network-attached disk. It's on by default for VMs in the current console; keep it on. Data **at rest** is always encrypted with Oracle-managed keys, whatever you choose here.
- **Encrypt this volume with a key that you manage** — use your own key from OCI Vault instead of Oracle's. This is compliance territory: extra setup, and if that key is ever deleted or disabled, the disk becomes unreadable. Leave it off.

### Block volumes

Extra disks you could create or attach at launch (up to ten). You'd pick an **attachment type** — *iSCSI* (Oracle's recommendation; the OS has to log in to the disk, which the Oracle Cloud Agent can do for you) or *paravirtualized* — and an **access type**: read/write, read/write shareable (several VMs at once) or read-only shareable. The bot needs none, and any you add later also counts against the 200 GB.

## Step 5 — Review and create

The Review step lists every section. Besides **Create** there's **Save as stack**, which saves the whole configuration as a Terraform template in Oracle's Resource Manager so you can re-create an identical setup later — useful insurance against idle reclamation (lesson 10-06).

After **Create**, the instance shows **Provisioning** and then **Running**, usually within a few minutes. Every operation is tracked as a **work request**; if something fails (such as *Out of host capacity*), the work request shows the exact error.

## The bot's choices at a glance

| Setting | Choice for the bot |
|---|---|
| Compartment | Root, or a `reelsbot` compartment |
| Availability / fault domain | Your region's AD / let Oracle choose |
| Capacity type | On-demand |
| Image | Canonical Ubuntu 24.04 (aarch64 build) |
| Shape | `VM.Standard.A1.Flex`, 2 OCPUs, 12 GB |
| Instance metadata service | Default (version 1 and 2) |
| Initialization script | Empty — `provision.sh` does the work |
| Maintenance | Defaults; "restore lifecycle state" ticked |
| Oracle Cloud Agent | Monitoring and Run Command on |
| Shielded / confidential | Off (not available on A1) |
| Network | Public subnet with internet gateway and route rule; ephemeral public IP |
| Security list | Default (SSH only) |
| SSH key | Your ed25519 public key |
| Boot volume | Default size, Balanced, in-transit encryption on |
| Block volumes | None |

> [!bot] In your bot
> Only three rows really matter for the bot to run: the **shape** (free and big enough), the **image** (Ubuntu, so the course's commands work) and the **network** (an internet route, so the bot can reach Telegram). Everything else only changes how the VM is looked after.

## Find out what you actually chose

### On the instance's page

Open **Compute → Instances → your instance**. The current console spreads the answers over tabs:

| Tab | What you'll find |
|---|---|
| **Details** | *Instance access*: public IP and username — everything `ssh` needs. *Instance details*: availability and fault domain, compartment, OCID, instance metadata service. *Image details*: the exact image name (look for `aarch64` and the build date). *Launch options*: networking type, in-transit encryption. *Shape configuration*: shape, OCPUs, memory, network bandwidth |
| **Networking** | The primary VNIC: private and public IP (ephemeral or reserved), subnet, VCN, network security groups, private DNS name |
| **Storage** | The boot volume: size, performance and encryption; any block volumes |
| **Security** | Shielded instance settings |
| **Management** | Oracle Cloud Agent plugins and maintenance events |
| **Monitoring** | CPU, memory and network graphs |
| **Work requests** | Every create, stop and start operation, with any errors |

The network itself lives under **Networking → Virtual cloud networks → your VCN**: its CIDR, subnets, route tables, internet gateway and security lists.

### From inside the VM

SSH in and let the machine tell you:

```bash
uname -m                 # aarch64 → an Arm (Ampere A1) machine
nproc                    # 2 → 2 OCPUs = 2 cores on A1
free -h                  # a little under 12 GiB total → your memory setting
df -h /                  # the root filesystem on your boot volume
ip -4 addr show          # only the private 10.0.0.x address; the public IP is mapped by Oracle
curl -s https://ifconfig.me; echo   # asks an outside website which address it sees: your public IP
cloud-init status        # "status: done" → first-boot setup (including your SSH key) finished
sudo iptables -S | grep 169.254 | head   # Oracle's protective rules for the disk endpoints
```

The metadata service will also read your choices back to you:

```bash
curl -s -H "Authorization: Bearer Oracle" http://169.254.169.254/opc/v2/instance/ | python3 -m json.tool | less
```

Look for `shape`, `shapeConfig` (`ocpus`, `memoryInGBs`), `region`, `availabilityDomain`, `faultDomain`, `image` (the image's OCID) and `metadata` → `ssh_authorized_keys` (the public key you gave the form). Press `q` to leave `less`.

## Which choices can you change later?

| Choice | Change it later? |
|---|---|
| Name, fault domain, compartment | ✅ Yes |
| OCPUs and memory of a Flex shape | ✅ Yes — the VM reboots. Stay within the free allowance |
| x86 shape → A1, or back | ❌ No — different processor architecture. Create a new VM |
| Availability domain | ❌ No |
| Capacity type | ❌ No |
| Image | ❌ Not in place — create a new VM (or replace its boot volume) |
| Instance metadata service version | ✅ Yes |
| Maintenance settings, agent plugins | ✅ Yes |
| Shielded instance | ❌ No |
| Subnet of the primary VNIC | ❌ No |
| Public IP | ✅ Remove it, add a new ephemeral one or attach a reserved one (the address changes) |
| Security list rules | ✅ Any time; they apply immediately |
| SSH keys | ✅ On the VM, in `~/.ssh/authorized_keys` — not through the form |
| Boot volume size | ✅ Grow only (never shrink), then grow the partition |
| Boot volume performance | ✅ Yes |

### Tidying up after experiments

- **Stop** keeps everything — disk, IP addresses, settings. The VM simply isn't running.
- **Terminate** deletes the VM for good. In the confirmation, **Permanently delete the attached boot volume** isn't ticked by default, so the disk is kept — handy for recovery, but it keeps using about 47 GB of your free 200 GB. Leftover disks live under Storage → Block Storage → Boot volumes.
- Unused VCNs cost nothing but clutter the console. Delete them under Networking → Virtual cloud networks; the console helps you remove the subnets and gateways inside first.

## Try it

1. Copy this card into your notes and fill it in from your instance's page. Next to each line, write one sentence on what it means for the bot:

   ```text
   Name and compartment:
   Region, AD, fault domain:
   Capacity type:
   Image (full name):
   Shape, OCPUs, memory, Gbps:
   VCN and subnet CIDRs:
   Private IP:
   Public IP (ephemeral/reserved):
   SSH key type:
   Metadata (v1+v2 or v2 only):
   Boot volume size, VPUs:
   In-transit encryption:
   Agent plugins switched on:
   Always Free? Why:
   ```

2. Do the Always Free maths for your shape: OCPUs × 744 and GB × 744. Confirm both are within 1,500 and 9,000. If the shape isn't free, or the totals are over, fix it now.
3. SSH in and run the "from inside the VM" commands. Match each output to a line of your card (`nproc` ↔ OCPUs, `free -h` ↔ memory, `ip -4 addr` ↔ private IP, `ifconfig.me` ↔ public IP).
4. Read the metadata JSON and find `shape`, `ocpus`, `memoryInGBs`, `availabilityDomain`, `faultDomain` and your SSH public key.
5. Open your VCN. Find the internet gateway, the route rule `0.0.0.0/0`, and the default security list; match each ingress rule to the table in this lesson.
6. Under Storage → Block Storage → Boot volumes, count how many boot volumes exist and how many GB they use in total. Delete leftovers from experiments you no longer need.

## Check yourself

**Q:** On Ampere A1, how many CPUs does `nproc` show for a 2-OCPU VM, and why would a 2-OCPU AMD VM show a different number?

**A:** 2. On A1 one OCPU is one physical core running one thread. On x86, one OCPU is one core running two threads (simultaneous multithreading), so a 2-OCPU AMD VM shows 4 vCPUs.

**Q:** Why is 2 OCPUs with 12 GB the largest Ampere A1 setup that can run all month for free?

**A:** The allowance is 1,500 OCPU-hours and 9,000 GB-hours a month. At most 744 hours in a month: 2 × 744 = 1,488 and 12 × 744 = 8,928 fit; a third OCPU would need 2,232 OCPU-hours.

**Q:** During the free trial, a 4-OCPU / 24 GB A1 VM runs fine. What happens when the trial ends?

**A:** It was running on trial credits. If the account's A1 instances exceed the Always Free amount when the trial ends, all of them are disabled and then deleted after 30 days, unless the account is upgraded. Resize to 2 OCPUs / 12 GB in total before then.

**Q:** `ip addr` on the VM shows only `10.0.0.57`. Is the public IP missing?

**A:** No. The public IP isn't configured inside the VM; Oracle's network translates (NAT) between the public address and the private one, so the operating system only ever sees the private IP.

**Q:** What's the difference between an ephemeral and a reserved public IP, and which does the bot need?

**A:** An ephemeral IP belongs to the instance: kept when it's stopped, released when it's terminated. A reserved IP stays yours until you delete it and can move between VMs. The bot only makes outgoing connections, so ephemeral is enough.

**Q:** The default security list allows SSH and some ICMP inbound, and nothing else. How can the bot still talk to Telegram?

**A:** The rules are stateful and outbound traffic is allowed to anywhere. Connections the VM starts, and the replies to them, are allowed; only new inbound connections are filtered.

**Q:** What does "Require an authorization header" do, and why leave it unticked on Ubuntu?

**A:** It allows only version 2 of the instance metadata service, where requests must include `Authorization: Bearer Oracle` — this blocks simple request-forgery attacks. Oracle lists Oracle Linux images as supporting it and warns that turning version 1 off on other images can stop you connecting, because the SSH key is fetched from metadata.

**Q:** Why are the Shielded instance and Confidential computing switches greyed out for an A1 VM?

**A:** Shielded instances are supported only on certain AMD and Intel shapes, and confidential computing needs AMD processor features. Ampere A1 supports neither.

**Q:** You terminate a test VM, but your free storage still looks used. Why?

**A:** Terminating keeps the boot volume unless "Permanently delete the attached boot volume" is ticked. Delete the leftover under Storage → Block Storage → Boot volumes.

**Q:** Preemptible capacity is half price. Why is it wrong for this bot?

**A:** Oracle can terminate preemptible instances at short notice whenever it needs the capacity, and they can't be stopped, started or converted to on-demand. A bot meant to run 24/7 needs on-demand capacity.

**Q:** SSH to a brand-new VM with a public IP just times out. What should you check first?

**A:** That the subnet can reach the internet: an internet gateway, a route rule sending `0.0.0.0/0` to it, and a security rule allowing port 22. The instance page's "Connect public subnet to internet" quick action adds whatever is missing.

## Go deeper

- [OCI: Creating an Instance](https://docs.oracle.com/iaas/Content/Compute/Tasks/launchinginstance.htm) — every field of the form, as Oracle documents it.
- [OCI: Compute Shapes](https://docs.oracle.com/iaas/Content/Compute/References/computeshapes.htm) — OCPUs vs vCPUs and the limits of each shape.
- [OCI: Always Free Resources](https://docs.oracle.com/iaas/Content/FreeTier/resourceref.htm) — the current free allowances and the idle rule.
- [OCI: Getting Instance Metadata](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/gettingmetadata.htm) — what the metadata service returns, and version 2.
- [OCI: Security Lists](https://docs.oracle.com/iaas/Content/Network/Concepts/securitylists.htm) — the default rules and how stateful rules work.
- [OCI: Public IP Addresses](https://docs.oracle.com/iaas/Content/Network/Tasks/managingpublicIPs.htm) — ephemeral and reserved addresses.
- [OCI: Platform Images](https://docs.oracle.com/en-us/iaas/Content/Compute/References/images.htm) — default users, the essential firewall rules and the UFW warning.
- [OCI: Quick action — connecting a public subnet to the internet](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/quick-action-internet-gateway.htm) — what it creates.
