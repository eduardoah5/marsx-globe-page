MarsX node for Linux x86_64
============================

This archive contains the MarsX daemon (marsxd), the RPC client (marsx-cli),
marsx-stratum.py (a solo Stratum bridge for SHA-256 ASIC miners), and
start-miner.sh (a one-command helper that starts the node, waits for sync,
and launches the bridge).
It was built in Release mode for Linux x86_64 from the marsx-adaptation branch,
commit 516b54e834036f93150ee34a47db659fced318fa.

The binaries need glibc 2.35 or newer (Ubuntu 22.04, Debian 12, and later
x86_64 releases). libevent, SQLite, and libstdc++ are linked statically.
Only the C library and libm are loaded from the system.

Extract
-------

  tar -xzf marsx-linux-x86_64.tar.gz
  cd marsx-linux-x86_64

Verify SHA-256
--------------

SHA256SUMS.txt is published next to the archive, not inside it. From the
directory that contains both files:

  sha256sum -c SHA256SUMS.txt

Quick start: sync and solo-mine
-------------------------------

Python 3.8 or newer is required (standard library only). Check with:
python3 --version

Then, from this directory:

  ./start-miner.sh

Or, if you already have a payout address:

  ./start-miner.sh marsx1yourpayoutaddress...

The helper:

  * Adds random localhost RPC credentials to ~/.marsx/marsx.conf only if
    rpcuser/rpcpassword are not already set. An existing config is reused,
    never overwritten.
  * Starts ./marsxd -daemon if the node is not already running.
  * Waits until RPC is ready and initialblockdownload is false, printing
    height and peer count while it syncs.
  * Loads or creates a local wallet named "miner" when you do not pass an
    address, then prints a marsx1... payout address. Back up that wallet.
  * Writes marsx-stratum.json and starts marsx-stratum.py.
  * Prints the stratum+tcp://<LAN-IP>:3433 URL to paste into a Bitaxe,
    Antminer, or other SHA-256 ASIC.

Press Ctrl+C to stop the Stratum bridge. marsxd keeps running. Stop the
node later with:

  ./marsx-cli stop

Keep TCP port 3433 on your LAN only. Do not port-forward it to the
internet. See "Firewall" below.

Start the node (manual)
-----------------------

  ./marsxd -daemon

The default data directory is ~/.marsx. If you use a config file, it is
~/.marsx/marsx.conf. The node creates that directory on first start.

Check status
------------

Run the client as the same user that started the daemon so it can use the
authentication cookie in the data directory:

  ./marsx-cli getblockchaininfo

Stop the node
-------------

  ./marsx-cli stop


Solo Mining with an ASIC (manual Stratum setup)
===============================================

Use this section if you prefer to configure RPC, the wallet, and
marsx-stratum.py yourself. start-miner.sh performs the same steps.

marsx-stratum.py sits between your ASIC miner and your own marsxd. It asks
the node for work (getblocktemplate), hands that work to the miner over
Stratum v1, and sends any solved block back to the node (submitblock). Every
block you find pays the address you put in the bridge config. This is solo
mining: there is no pool, and nobody pays you except the network when your
miner finds a block.

Prerequisites
-------------

  * Python 3.8 or newer. The bridge uses only the Python standard library,
    so there is nothing to pip install. Check with: python3 --version
  * A running marsxd that has finished syncing (see "Check status" above).
    On mainnet, getblocktemplate only returns work when the node is out of
    initial block download and has at least one peer. Wait until
    "initialblockdownload" is false in getblockchaininfo and
    getconnectioncount is 1 or more.
  * A MarsX payout address (step 2 below).
  * A SHA-256 ASIC (for example an Antminer S9) on the same LAN as this
    machine.

Step 1: Give the bridge RPC access to your node
-----------------------------------------------

The bridge logs in to the node with a username and password (it does not read
the cookie file). Stop the node, add these two lines to ~/.marsx/marsx.conf,
and start it again. Pick your own long random password, for example from:
openssl rand -hex 24

  server=1
  rpcuser=miner
  rpcpassword=PUT_YOUR_OWN_LONG_RANDOM_PASSWORD_HERE

  ./marsx-cli stop
  ./marsxd -daemon

Keep it private: chmod 600 ~/.marsx/marsx.conf
The RPC port (37420) stays bound to localhost, which is what you want when
the bridge runs on the same machine as the node. Do not open RPC to your LAN
or the internet.

Step 2: Create a payout address
-------------------------------

  ./marsx-cli createwallet miner
  ./marsx-cli -rpcwallet=miner getnewaddress "" bech32

This prints a marsx1... address. Back up that wallet (./marsx-cli
-rpcwallet=miner backupwallet /safe/place/miner-wallet.dat) before you mine
to it, and keep the backup private.

Step 3: Write the bridge config
-------------------------------

marsx-stratum.py reads one JSON file, passed with --config. It has no other
command-line options and does not read environment variables. From the
marsx-linux-x86_64 directory:

  cat > marsx-stratum.json <<'EOF'
  {
    "rpc_host": "127.0.0.1",
    "rpc_port": 37420,
    "rpc_user": "miner",
    "rpc_password": "PUT_THE_SAME_RPC_PASSWORD_HERE",
    "payout_address": "marsx1PUT_YOUR_PAYOUT_ADDRESS_HERE",
    "stratum_bind": "192.168.1.20",
    "stratum_port": 3433,
    "share_difficulty": 16384,
    "log": "marsx-stratum.log"
  }
  EOF
  chmod 600 marsx-stratum.json

What the keys mean:

  rpc_host, rpc_port    Where marsxd RPC is. Defaults: 127.0.0.1 and no
                        default port, so set rpc_port to 37420 for mainnet.
  rpc_user, rpc_password  Must match rpcuser and rpcpassword in marsx.conf.
  payout_address        The marsx1... address that receives every block
                        reward in solo mode. The bridge asks your node to
                        validate it at startup and exits if it is invalid.
  stratum_bind          The local IP address the bridge listens on. If you
                        leave this out it listens on 0.0.0.0 (every network
                        interface), so set it to your machine's LAN address
                        (for example 192.168.1.20) or to 127.0.0.1 for a
                        miner running on the same machine.
  stratum_port          Defaults to 3433.
  share_difficulty      Difficulty sent to the miner. 16384 suits one
                        Antminer S9 (about 14 TH/s, roughly one share every
                        5 seconds). Roughly: share_difficulty = hashrate in
                        hashes per second * seconds per share / 2^32. If
                        shares in the log arrive more often than every 2
                        seconds, double it. If they are further apart than
                        about 15 seconds, halve it. Restart the bridge after
                        changing it.
  log                   Optional log file. The bridge also prints to the
                        terminal.
  refresh_seconds       Optional. How often the bridge asks the node for fresh
                        work. Default 30.
  miner_password        Optional. If empty or missing, the bridge accepts any
                        password from the miner. If you set it, the miner's
                        password field must match it exactly.
  debug                 Optional. true or false, default false.

Other keys exist for a multi-miner payout mode (payout_mode "pplns",
operator_fee_percent, payout_window, max_coinbase_outputs,
min_payout_satoshis). Leave them out for plain solo mining.

Step 4: Start the bridge
------------------------

With the node running and synced:

  nohup python3 marsx-stratum.py --config marsx-stratum.json >> marsx-stratum.out 2>&1 &

On success marsx-stratum.out (and marsx-stratum.log) show a line like:

  LISTEN stratum=192.168.1.20:3433 difficulty=16384.0 mode=solo fee=0 auth=open rpc=37420 debug=no

To run it in the foreground instead, leave off nohup, the redirect and the
final &. Press Ctrl+C to stop it. In the background, stop it with:

  pkill -f marsx-stratum.py

If it exits at startup with an RPC error, the usual causes are a wrong
rpc_port, user or password, a node that is still syncing, or a node with no
peers yet.

Step 5: Point the miner at the bridge
-------------------------------------

On the ASIC's web page (on an Antminer: Miner Configuration), fill in Pool 1
and leave Pools 2 and 3 empty:

  URL       stratum+tcp://<node-ip>:3433
  Worker    <your marsx1 payout address>.s9a
  Password  x

<node-ip> is the LAN address of the machine running marsxd and the bridge,
for example 192.168.1.20. In solo mode the worker name is only a label that
appears in the bridge log; the coins always go to payout_address from the
config, so use a different suffix (.s9a, .s9b, ...) for each miner. If you
set miner_password, put that string in the Password field instead of x.

The miner is working when the bridge log shows AUTHORIZE and JOB lines for
your worker, followed by "SHARE accepted" lines. A share that solves a block is logged
with block=yes and the node's submitblock answer (submit=ok when accepted).

Firewall: opening TCP port 3433
-------------------------------

The bridge is an unauthenticated network service (unless you set
miner_password), and anyone who can reach port 3433 can connect and use your
node's work. Only open it to your miner, not to the internet.

  * Do NOT port-forward 3433 on your router, and do not allow it from
    "anywhere".
  * Allow it only from your LAN subnet or from the miner's single IP.

On Ubuntu/Debian with ufw (replace the subnet or IP with your own):

  sudo ufw allow from 192.168.1.0/24 to any port 3433 proto tcp
  # or, for one miner only:
  sudo ufw allow from 192.168.1.50 to any port 3433 proto tcp
  sudo ufw status

With plain iptables:

  sudo iptables -A INPUT -p tcp -s 192.168.1.0/24 --dport 3433 -j ACCEPT
  sudo iptables -A INPUT -p tcp --dport 3433 -j DROP

If your host is a cloud server, also restrict the cloud provider's security
group or firewall for TCP 3433 to your miner's public IP.

Check from the miner's side of the network that the port is reachable, for
example from another LAN machine:

  nc -vz 192.168.1.20 3433

Ports used by MarsX mainnet:

  37421  P2P (node to node)
  37420  RPC (keep on localhost)
  3433   Stratum bridge (your miners only)
