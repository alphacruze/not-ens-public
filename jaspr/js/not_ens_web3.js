(function () {
  const ETHEREUM_RPC_URLS = [
    'https://eth.drpc.org',
    'https://rpc.ankr.com/eth',
    'https://1rpc.io/eth',
    'https://ethereum.blockpi.network/v1/rpc/public',
    'https://eth.llamarpc.com',
  ];
  const OPTIMISM_RPC_URL = 'https://mainnet.optimism.io';
  const MEGAETH_RPC_URL = 'https://mainnet.megaeth.com/rpc';
  const MEGAETH_CHAIN_ID = 4326;

  const MEGA_NAMES = '0x5B424C6CCba77b32b9625a6fd5A30D409d20d997';
  const MEGA_USDM = '0xFAfDdbb3FC7688494971a79cc65DCa3EF82079E7';
  const MEGA_NODE =
    '0x892fab39f6d2ae901009febba7dbdd0fd85e8a1651be6b8901774cdef395852f';
  const MEGA_GRACE_PERIOD = 90 * 24 * 60 * 60;

  const megaNamesAbi = [
    'function calculateFee(uint256 labelLength, uint256 numYears) view returns (uint256)',
    'function records(uint256 tokenId) view returns (string label, uint256 parent, uint64 expiresAt, uint64 epoch, uint64 parentEpoch)',
    'function register(string label, address owner, uint256 numYears) returns (uint256)',
    'function registrationOpen() view returns (bool)',
    'function addr(uint256 tokenId) view returns (address)',
    'function getName(address addr) view returns (string)',
    'function currentPremium(uint256 tokenId) view returns (uint256)',
    'function text(uint256 tokenId, string key) view returns (string)',
    'function setText(uint256 tokenId, string key, string value)',
  ];
  const erc20Abi = ['function approve(address spender, uint256 amount) returns (bool)'];

  const NAMEBASE_TLD = '0x01eBCf32e4b5da0167eaacEA1050B2be63122B6f';
  const NAMEBASE_SLD = '0x7963bfA8F8f914b9776ac6259a8C39965d26f42F';
  const NAMEBASE_REGISTRATION_MANAGER =
    '0xfda87CC032cD641ac192027353e5B25261dfe6b3';

  const ENS_REGISTRY = '0x00000000000C2E074eC69A0dFb2997BA734C16';
  const WNS_CONTRACT = '0x0000000000696760E15f265e828DB644A0c242EB';
  const GNS_CONTRACT = '0x9d51d507bc7264d4fe8ad1cf7fe191933a0a81d6';

  const weiNamesAbi = [
    'function isAvailable(string label, uint256 parentId) view returns (bool)',
    'function getFee(uint256 length) view returns (uint256)',
    'function computeId(string fullName) pure returns (uint256)',
    'function ownerOf(uint256 tokenId) view returns (address)',
    'function reverseResolve(address addr) view returns (string)',
    'function resolve(uint256 tokenId) view returns (address)',
    'function commit(bytes32 commitment)',
    'function reveal(string label, bytes32 secret) payable returns (uint256)',
    'function makeCommitment(string label, address owner, bytes32 secret) pure returns (bytes32)',
    'function text(uint256 tokenId, string key) view returns (string)',
    'function setText(uint256 tokenId, string key, string value)',
  ];

  const ensRegistryAbi = [
    'function resolver(bytes32 node) view returns (address)',
    'function owner(bytes32 node) view returns (address)',
  ];

  const ensResolverAbi = [
    'function addr(bytes32 node) view returns (address)',
    'function text(bytes32 node, string key) view returns (string)',
    'function name(bytes32 node) view returns (string)',
  ];

  const MIGRATION_TEXT_KEYS = [
    'text',
    'url',
    'avatar',
    'description',
    'name',
    'display',
    'email',
    'mail',
    'header',
    'location',
    'timezone',
    'language',
    'pronouns',
    'com.twitter',
    'com.github',
    'com.discord',
    'com.reddit',
    'com.linkedin',
    'social.bsky',
    'social.mastodon',
    'org.telegram',
    'org.matrix',
    'io.keybase',
    'network.dm3.profile',
    'network.dm3.deliveryService',
  ];

  const DOTMEGA_API = 'https://api.dotmega.domains';
  const ENSTATE_API = 'https://enstate.rs';

  function uniqueKeys(keys) {
    return [...new Set(keys.filter((k) => k != null && String(k).length > 0))];
  }

  async function lookupEnsRecords(ensName) {
    try {
      const url = `${ENSTATE_API}/n/${encodeURIComponent(ensName)}`;
      const response = await fetch(url);
      if (!response.ok) return {};
      const data = await response.json();
      const records = data?.records;
      if (!records || typeof records !== 'object') return {};
      const result = {};
      for (const [key, value] of Object.entries(records)) {
        if (value != null && String(value).length > 0) {
          result[key] = String(value);
        }
      }
      return result;
    } catch (_) {
      return {};
    }
  }

  async function collectTextRecords({
    contractAddress,
    abi,
    tokenId,
    readFn,
    seedKeys = [],
  }) {
    const allKeys = uniqueKeys([...MIGRATION_TEXT_KEYS, ...seedKeys]);
    return await readTextRecords(contractAddress, abi, tokenId, allKeys, readFn);
  }

  async function lookupMegaTextRecords(fullName) {
    try {
      const url = `${DOTMEGA_API}/lookup?name=${encodeURIComponent(fullName)}`;
      const response = await fetch(url);
      if (!response.ok) return {};
      const data = await response.json();
      const records = data?.textRecords;
      if (!records || typeof records !== 'object') return {};
      const result = {};
      for (const [key, value] of Object.entries(records)) {
        if (value != null && String(value).length > 0) {
          result[key] = String(value);
        }
      }
      return result;
    } catch (_) {
      return {};
    }
  }

  function ensNamehash(name) {
    const ethers = getEthers();
    if (typeof ethers.namehash === 'function') {
      return ethers.namehash(name);
    }
    const normalized = getEnsNormalize().ens_normalize(name);
    const labels = normalized.split('.');
    let node = ethers.ZeroHash;
    for (let i = labels.length - 1; i >= 0; i--) {
      const labelHash = ethers.keccak256(ethers.toUtf8Bytes(labels[i]));
      node = ethers.keccak256(
        ethers.solidityPacked(['bytes32', 'bytes32'], [node, labelHash]),
      );
    }
    return node;
  }

  function ensReverseNode(address) {
    const addr = String(address).toLowerCase().replace(/^0x/, '');
    return ensNamehash(addr + '.addr.reverse');
  }

  function weiGnsContractAddress(serviceId) {
    if (serviceId === 'wns') return WNS_CONTRACT;
    if (serviceId === 'gns') return GNS_CONTRACT;
    return null;
  }

  async function readTextRecords(contractAddress, abi, tokenId, keys, readFn) {
    const records = {};
    for (const key of keys) {
      try {
        const val = await readFn(contractAddress, abi, 'text', [tokenId, key]);
        if (val != null && String(val).length > 0) {
          records[key] = String(val);
        }
      } catch (_) {
        // Skip missing keys.
      }
    }
    return records;
  }

  const namebaseTldAbi = [
    'function name(bytes32 namehash) view returns (string)',
    'function exists(uint256 tokenId) view returns (bool)',
  ];
  const namebaseSldAbi = ['function exists(uint256 tokenId) view returns (bool)'];
  const namebaseRegistrationManagerAbi = [
    'function getRenewalPricePerDay(address addr, bytes32 parentNamehash, string label, uint256 registrationLength) view returns (uint256)',
  ];

  const tldNamehashCache = new Map();
  const WALLET_STORAGE_KEY = 'not_ens_wallet_uuid';
  const LEGACY_WALLET_UUID = 'legacy-injected';

  let selectedProvider = null;
  const discoveredWallets = new Map();
  let walletDiscoveryReady = false;

  function detectProviderLabel(provider) {
    if (!provider) return 'Injected Wallet';
    if (provider.isRabby) return 'Rabby';
    if (provider.isAmbire) return 'Ambire';
    if (provider.isMetaMask) return 'MetaMask';
    if (provider.isCoinbaseWallet || provider.isCoinbaseBrowser) return 'Coinbase Wallet';
    if (provider.isBraveWallet) return 'Brave Wallet';
    if (provider.isUniswapWallet || provider.isUniswap) return 'Uniswap Wallet';
    if (provider.isPhantom) return 'Phantom';
    if (provider.isTrust || provider.isTrustWallet) return 'Trust Wallet';
    const name = provider.constructor?.name;
    if (name && name !== 'Object' && name !== 'Proxy') return name;
    return 'Injected Wallet';
  }

  function isProviderRegistered(provider) {
    for (const entry of discoveredWallets.values()) {
      if (entry.provider === provider) return true;
    }
    return false;
  }

  function providerIdentityKey(info, provider) {
    if (info?.rdns && !info.rdns.startsWith('legacy.')) return info.rdns;
    if (provider?.isRabby) return 'io.rabby';
    if (provider?.isAmbire) return 'io.ambire';
    if (provider?.isMetaMask && !provider?.isRabby) return 'io.metamask';
    if (provider?.isUniswapWallet || provider?.isUniswap) return 'io.uniswap';
    if (provider?.isCoinbaseWallet || provider?.isCoinbaseBrowser) {
      return 'com.coinbase.wallet';
    }
    if (provider?.isBraveWallet) return 'com.brave.wallet';
    if (info?.uuid) return 'uuid:' + info.uuid;
    return 'unknown';
  }

  function isIdentityRegistered(identityKey) {
    for (const entry of discoveredWallets.values()) {
      if (providerIdentityKey(entry.info, entry.provider) === identityKey) {
        return true;
      }
    }
    return false;
  }

  function registerLegacyProviders() {
    const eth = window.ethereum;
    if (!eth) return;

    const providers = [];
    if (Array.isArray(eth.providers) && eth.providers.length > 0) {
      providers.push(...eth.providers);
    } else {
      providers.push(eth);
    }

    providers.forEach((provider, index) => {
      if (isProviderRegistered(provider)) return;
      const identityKey = providerIdentityKey(null, provider);
      if (identityKey !== 'unknown' && isIdentityRegistered(identityKey)) return;
      const label = detectProviderLabel(provider);
      const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const uuid = `legacy-provider-${index}-${slug}`;
      discoveredWallets.set(uuid, {
        info: {
          uuid,
          name: label,
          icon: '',
          rdns: `legacy.${slug}`,
        },
        provider,
      });
    });
  }

  function initWalletDiscovery() {
    if (walletDiscoveryReady) return;
    walletDiscoveryReady = true;
    window.addEventListener('eip6963:announceProvider', (event) => {
      const detail = event.detail;
      if (!detail?.info?.uuid || !detail?.provider) return;
      discoveredWallets.set(detail.info.uuid, {
        info: detail.info,
        provider: detail.provider,
      });
      const savedUuid = window.localStorage.getItem(WALLET_STORAGE_KEY);
      if (savedUuid && savedUuid === detail.info.uuid) {
        selectedProvider = detail.provider;
      }
    });
    registerLegacyProviders();
    window.dispatchEvent(new Event('eip6963:requestProvider'));
  }

  function hasAnyWalletSource() {
    return discoveredWallets.size > 0 || getLegacyProvider() != null;
  }

  async function pollWalletDiscovery(timeoutMs) {
    initWalletDiscovery();
    registerLegacyProviders();
    let deadline = Date.now() + timeoutMs;
    let lastCount = discoveredWallets.size;
    while (Date.now() < deadline) {
      window.dispatchEvent(new Event('eip6963:requestProvider'));
      await new Promise((resolve) => setTimeout(resolve, 50));
      registerLegacyProviders();
      if (discoveredWallets.size > lastCount) {
        lastCount = discoveredWallets.size;
        deadline = Math.max(deadline, Date.now() + 150);
      }
    }
  }

  async function waitForWalletDiscovery(timeoutMs) {
    await pollWalletDiscovery(timeoutMs);
  }

  async function waitForSavedWallet(uuid, timeoutMs) {
    if (!uuid || uuid === LEGACY_WALLET_UUID) return;
    initWalletDiscovery();
    if (discoveredWallets.has(uuid)) return;
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      window.dispatchEvent(new Event('eip6963:requestProvider'));
      if (discoveredWallets.has(uuid)) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }

  function getLegacyProvider() {
    if (window.ethereum?.providers?.length) {
      return window.ethereum.providers[0];
    }
    return window.ethereum ?? null;
  }

  function setSelectedProvider(uuid) {
    if (!uuid) {
      selectedProvider = null;
      return;
    }
    const entry = discoveredWallets.get(uuid);
    if (entry?.provider) {
      selectedProvider = entry.provider;
      return;
    }
    if (uuid === LEGACY_WALLET_UUID) {
      const legacy = getLegacyProvider();
      if (!legacy) throw new Error('No injected wallet found');
      selectedProvider = legacy;
      return;
    }
    throw new Error(
      'Wallet provider not found. Re-open the wallet picker and try again.',
    );
  }

  function getActiveProvider() {
    if (selectedProvider) return selectedProvider;
    const savedUuid = window.localStorage.getItem(WALLET_STORAGE_KEY);
    if (!savedUuid) return null;
    const entry = discoveredWallets.get(savedUuid);
    if (entry?.provider) return entry.provider;
    if (savedUuid === LEGACY_WALLET_UUID) return getLegacyProvider();
    return null;
  }

  function listDiscoveredWalletInfos() {
    const best = new Map();

    for (const entry of discoveredWallets.values()) {
      const key = providerIdentityKey(entry.info, entry.provider);
      const isLegacy = entry.info.uuid.startsWith('legacy-');
      const score = entry.info.icon ? 3 : isLegacy ? 0 : 2;
      const existing = best.get(key);
      if (!existing || score > existing.score) {
        best.set(key, { info: entry.info, score });
      }
    }

    const wallets = Array.from(best.values()).map(({ info }) => ({
      uuid: info.uuid,
      name: info.name,
      icon: info.icon || '',
      rdns: info.rdns || '',
    }));

    if (wallets.length === 0 && getLegacyProvider()) {
      wallets.push({
        uuid: LEGACY_WALLET_UUID,
        name: detectProviderLabel(getLegacyProvider()),
        icon: '',
        rdns: 'legacy.injected',
      });
    }
    return wallets.sort((a, b) => a.name.localeCompare(b.name));
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let activePickerModal = null;
  let activePickerKeyHandler = null;

  function ensurePickerStyles() {
    if (document.getElementById('not-ens-wallet-picker-styles')) return;
    const style = document.createElement('style');
    style.id = 'not-ens-wallet-picker-styles';
    style.textContent = `
      .not-ens-wallet-picker-overlay {
        position: fixed;
        inset: 0;
        z-index: 10000;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .not-ens-wallet-picker-backdrop {
        position: absolute;
        inset: 0;
        border: 0;
        padding: 0;
        margin: 0;
        background: rgba(0, 0, 0, 0.4);
        cursor: pointer;
      }
      .not-ens-wallet-picker-panel {
        position: relative;
        z-index: 1;
        background: #fff;
        border-radius: 12px;
        padding: 1.5rem;
        width: min(420px, 90vw);
        max-height: 80vh;
        overflow: auto;
        box-shadow: 0 12px 40px rgba(15, 23, 42, 0.2);
        font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      }
      .not-ens-wallet-picker-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 8px;
      }
      .not-ens-wallet-picker-header h3 {
        margin: 0;
        font-size: 1.1rem;
      }
      .not-ens-wallet-picker-close {
        border: 0;
        background: transparent;
        font-size: 24px;
        line-height: 1;
        cursor: pointer;
        color: #64748b;
      }
      .not-ens-wallet-picker-note,
      .not-ens-wallet-picker-status {
        font-size: 13px;
        color: #64748b;
        margin: 12px 0;
      }
      .not-ens-wallet-picker-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin-top: 8px;
      }
      .not-ens-wallet-picker-option {
        display: flex;
        align-items: center;
        width: 100%;
        padding: 12px;
        border-radius: 8px;
        border: 1px solid #e2e8f0;
        background: #fff;
        cursor: pointer;
        text-align: left;
      }
      .not-ens-wallet-picker-option:hover {
        background: #f8fafc;
        border-color: #0284c7;
      }
      .not-ens-wallet-picker-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        border-radius: 6px;
        margin-right: 12px;
        background: #e0f2fe;
        color: #0284c7;
        font-weight: 700;
        font-size: 14px;
        flex-shrink: 0;
      }
      .not-ens-wallet-picker-img {
        width: 28px;
        height: 28px;
        border-radius: 6px;
        margin-right: 12px;
        object-fit: contain;
        flex-shrink: 0;
      }
      .not-ens-wallet-picker-name {
        font-weight: 600;
        font-size: 15px;
        color: #0f172a;
      }
    `;
    document.head.appendChild(style);
  }

  function removePickerModal() {
    if (activePickerKeyHandler) {
      document.removeEventListener('keydown', activePickerKeyHandler);
      activePickerKeyHandler = null;
    }
    if (activePickerModal) {
      activePickerModal.remove();
      activePickerModal = null;
    }
  }

  function renderPickerWalletList(listEl, statusEl, wallets, discovering) {
    listEl.innerHTML = '';
    for (const wallet of wallets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'not-ens-wallet-picker-option';
      const initial =
        (wallet.name || '').trim().charAt(0).toUpperCase() || '◎';
      const iconHtml = wallet.icon
        ? '<img class="not-ens-wallet-picker-img" src="' +
          escapeHtml(wallet.icon) +
          '" alt="">'
        : '<span class="not-ens-wallet-picker-icon">' +
          escapeHtml(initial) +
          '</span>';
      btn.innerHTML =
        iconHtml +
        '<span class="not-ens-wallet-picker-name">' +
        escapeHtml(wallet.name) +
        '</span>';
      btn.dataset.uuid = wallet.uuid;
      listEl.appendChild(btn);
    }

    if (discovering && wallets.length === 0) {
      statusEl.textContent = 'Discovering wallets...';
    } else if (!discovering && wallets.length === 0) {
      statusEl.textContent =
        'No wallets detected. Install MetaMask, Rabby, or another Web3 wallet.';
    } else if (discovering) {
      statusEl.textContent = 'Still discovering wallets...';
    } else {
      statusEl.textContent = 'Select a wallet below:';
    }
  }

  async function showWalletPickerModal() {
    removePickerModal();
    ensurePickerStyles();

    return new Promise((resolve) => {
      let settled = false;
      const finish = (uuid) => {
        if (settled) return;
        settled = true;
        removePickerModal();
        resolve(uuid);
      };

      activePickerKeyHandler = (event) => {
        if (event.key === 'Escape') finish(null);
      };
      document.addEventListener('keydown', activePickerKeyHandler);

      const overlay = document.createElement('div');
      overlay.className = 'not-ens-wallet-picker-overlay';
      overlay.id = 'not-ens-wallet-picker-overlay';

      const backdrop = document.createElement('button');
      backdrop.type = 'button';
      backdrop.className = 'not-ens-wallet-picker-backdrop';
      backdrop.setAttribute('aria-label', 'Close wallet picker');
      backdrop.addEventListener('click', () => finish(null));

      const panel = document.createElement('div');
      panel.className = 'not-ens-wallet-picker-panel';

      const header = document.createElement('div');
      header.className = 'not-ens-wallet-picker-header';
      header.innerHTML =
        '<h3>Connect a wallet</h3>' +
        '<button type="button" class="not-ens-wallet-picker-close" aria-label="Close">×</button>';
      header.querySelector('.not-ens-wallet-picker-close').addEventListener(
        'click',
        () => finish(null),
      );

      const note = document.createElement('p');
      note.className = 'not-ens-wallet-picker-note';
      note.textContent =
        'Pick the wallet you want to connect. Wallets that support EIP-6963 appear here even when another extension owns window.ethereum.';

      const status = document.createElement('p');
      status.className = 'not-ens-wallet-picker-status';
      status.textContent = 'Discovering wallets...';

      const list = document.createElement('div');
      list.className = 'not-ens-wallet-picker-list';
      list.addEventListener('click', (event) => {
        const option = event.target.closest('.not-ens-wallet-picker-option');
        if (!option?.dataset?.uuid) return;
        finish(option.dataset.uuid);
      });

      panel.appendChild(header);
      panel.appendChild(note);
      panel.appendChild(status);
      panel.appendChild(list);
      overlay.appendChild(backdrop);
      overlay.appendChild(panel);
      document.body.appendChild(overlay);
      activePickerModal = overlay;

      (async () => {
        renderPickerWalletList(list, status, [], true);
        await pollWalletDiscovery(500);
        renderPickerWalletList(
          list,
          status,
          listDiscoveredWalletInfos(),
          true,
        );
        await pollWalletDiscovery(300);
        renderPickerWalletList(
          list,
          status,
          listDiscoveredWalletInfos(),
          false,
        );
      })();
    });
  }

  async function ensureChain(chainId) {
    const ethereum = getActiveProvider();
    if (!ethereum) throw new Error('No wallet found');
    const target = '0x' + Number(chainId).toString(16);
    const currentChain = await ethereum.request({ method: 'eth_chainId' });
    if (currentChain === target) return;
    try {
      await ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: target }],
      });
    } catch (error) {
      throw new Error('Please switch your wallet to chain ' + chainId + ' to continue');
    }
  }

  function encodeContractCall(contractAddress, abi, method, args) {
    const ethers = getEthers();
    const iface = new ethers.Interface(normalizeAbi(abi));
    const fnName = method.includes('(') ? method.split('(')[0] : method;
    const data = iface.encodeFunctionData(fnName, args || []);
    return {
      to: contractAddress,
      data,
      value: '0x0',
    };
  }

  async function getWalletCapabilities(address) {
    const ethereum = getActiveProvider();
    if (!ethereum) return null;
    try {
      return await ethereum.request({
        method: 'wallet_getCapabilities',
        params: [address],
      });
    } catch (_) {
      return null;
    }
  }

  async function supportsAtomicBatch(chainId, address) {
    const caps = await getWalletCapabilities(address);
    if (!caps) return false;
    const chainHex = '0x' + Number(chainId).toString(16);
    const status = caps[chainHex]?.atomic?.status;
    return status === 'supported' || status === 'ready';
  }

  async function sendWalletCallsBatch(chainId, from, calls, atomicRequired) {
    const ethereum = getActiveProvider();
    if (!ethereum) throw new Error('No wallet found');
    await ensureChain(chainId);
    const chainHex = '0x' + Number(chainId).toString(16);
    const result = await ethereum.request({
      method: 'wallet_sendCalls',
      params: [
        {
          version: '2.0.0',
          chainId: chainHex,
          from,
          atomicRequired: Boolean(atomicRequired),
          calls,
        },
      ],
    });
    if (result?.id) {
      try {
        await ethereum.request({
          method: 'wallet_showCallsStatus',
          params: [result.id],
        });
      } catch (_) {
        // Optional EIP-5792 helper for clearer wallet UX (EIP-7730-friendly).
      }
    }
    return result;
  }

  async function sendContractTx(chainId, contractAddress, abi, method, args, valueWei) {
    const ethereum = getActiveProvider();
    if (!ethereum) throw new Error('No wallet found');
    await ensureChain(chainId);
    const provider = new (getEthers().BrowserProvider)(ethereum);
    const signer = await provider.getSigner();
    const ethers = getEthers();
    const contract = new ethers.Contract(
      contractAddress,
      normalizeAbi(abi),
      signer,
    );
    const fn = resolveContractFunction(contract, method);
    const overrides = {};
    if (valueWei && valueWei !== '0') {
      overrides.value = BigInt(valueWei);
    }
    const tx = await fn(...(args || []), overrides);
    const receipt = await tx.wait();
    return { hash: tx.hash, receipt: serializeReceipt(receipt) };
  }

  function getEthers() {
    if (!window.ethers) throw new Error('ethers.js not loaded');
    return window.ethers;
  }

  function getEnsNormalize() {
    if (!window.ensNormalize) throw new Error('ens-normalize not loaded');
    return window.ensNormalize;
  }

  function readProvider() {
    return rpcProvider(ETHEREUM_RPC_URLS[0]);
  }

  let cachedEthereumRpcUrl = null;

  async function getPublicRpcProvider() {
    if (cachedEthereumRpcUrl) {
      return rpcProvider(cachedEthereumRpcUrl);
    }
    for (const url of ETHEREUM_RPC_URLS) {
      try {
        const provider = rpcProvider(url);
        await provider.getBlockNumber();
        cachedEthereumRpcUrl = url;
        return provider;
      } catch (_) {
        continue;
      }
    }
    throw new Error('No working Ethereum RPC available');
  }

  async function getReadProvider() {
    const ethers = getEthers();

    // Prefer wallet for eth_call reads (text, computeId, etc.).
    try {
      const ethereum = getActiveProvider();
      if (ethereum) {
        const provider = new ethers.BrowserProvider(ethereum);
        const network = await provider.getNetwork();
        if (Number(network.chainId) === 1) {
          return provider;
        }
      }
    } catch (_) {
      // Fall through to public RPC list.
    }

    return await getPublicRpcProvider();
  }

  function optimismProvider() {
    return rpcProvider(OPTIMISM_RPC_URL);
  }

  function megaProvider() {
    return rpcProvider(MEGAETH_RPC_URL);
  }

  function rpcProvider(rpcUrl) {
    const ethers = getEthers();
    let network;
    if (rpcUrl === OPTIMISM_RPC_URL || rpcUrl.includes('optimism')) {
      network = ethers.Network.from(10);
    } else if (rpcUrl === MEGAETH_RPC_URL || rpcUrl.includes('megaeth')) {
      network = ethers.Network.from({ chainId: MEGAETH_CHAIN_ID, name: 'megaeth' });
    } else {
      network = ethers.Network.from(1);
    }
    return new ethers.JsonRpcProvider(rpcUrl, network, { staticNetwork: network });
  }

  function contractAt(contractAddress, abi, runner) {
    const ethers = getEthers();
    const target = ethers.getAddress(String(contractAddress));
    return new ethers.Contract(target, normalizeAbi(abi), runner, { disableEns: true });
  }

  async function browserProvider() {
    const ethereum = getActiveProvider();
    if (!ethereum) throw new Error('No wallet found');
    return new (getEthers().BrowserProvider)(ethereum);
  }

  function normalizeAbi(abi) {
    return Array.isArray(abi) ? abi : Array.from(abi);
  }

  function resolveContractFunction(contract, method) {
    if (method.includes('(')) {
      const fn = contract[method];
      if (typeof fn === 'function') return fn;
    }

    const direct = contract[method];
    if (typeof direct === 'function') return direct;

    try {
      const resolved = contract.getFunction(method);
      if (typeof resolved === 'function') return resolved;
    } catch (_) {
      // fall through
    }

    throw new Error('Unknown contract method: ' + method);
  }

  let walletButtonCallback = null;
  let walletClickListenerRegistered = false;
  let walletButtonState = {
    address: null,
    connecting: false,
    walletName: '',
    walletIcon: '',
    ethBalance: null,
    usdmBalance: null,
    ethUsdRate: null,
    walletMenuOpen: false,
    balancesOpen: false,
  };

  function formatBalanceShort(value) {
    const n = parseFloat(value);
    if (!Number.isFinite(n)) return '0';
    if (n === 0) return '0';
    if (n < 0.0001) return '<0.0001';
    const formatted = n < 1 ? n.toFixed(4) : n.toFixed(2);
    return formatted.replace(/\.?0+$/, '');
  }

  function computeBalanceUsd(eth, usdm, ethUsdRate) {
    const ethN = parseFloat(eth) || 0;
    const usdmN = parseFloat(usdm) || 0;
    const rate = parseFloat(ethUsdRate) || 0;
    return ethN * rate + usdmN;
  }

  function ensureWalletClickListener() {
    if (walletClickListenerRegistered) return;
    walletClickListenerRegistered = true;
    document.addEventListener('click', (event) => {
      const host = document.getElementById('not-ens-wallet-btn-host');
      if (!host || host.contains(event.target)) return;
      if (!walletButtonState.walletMenuOpen && !walletButtonState.balancesOpen) return;
      walletButtonState.walletMenuOpen = false;
      walletButtonState.balancesOpen = false;
      renderWalletButtonHost();
    });
  }

  function getWalletDisplayInfo(uuid) {
    if (!uuid) return { name: 'Wallet', icon: '' };
    const entry = discoveredWallets.get(uuid);
    if (!entry?.info) return { name: 'Wallet', icon: '' };
    return {
      name: entry.info.name || 'Wallet',
      icon: entry.info.icon || '',
    };
  }

  function copyWalletAddress(address) {
    if (!address) return;
    navigator.clipboard.writeText(address).then(() => {
      if (walletButtonCallback) {
        walletButtonCallback({ toast: 'Wallet address copied' });
      }
    });
  }

  function createWalletIcon(name, iconUrl) {
    if (iconUrl) {
      const img = document.createElement('img');
      img.className = 'wallet-btn-icon';
      img.src = iconUrl;
      img.alt = '';
      return img;
    }
    const span = document.createElement('span');
    span.className = 'wallet-btn-icon placeholder';
    span.textContent = (name || 'W').trim().charAt(0).toUpperCase() || '◎';
    return span;
  }

  function disconnectWalletUi() {
    selectedProvider = null;
    window.localStorage.removeItem(WALLET_STORAGE_KEY);
    walletButtonState = {
      address: null,
      connecting: false,
      walletName: '',
      walletIcon: '',
      ethBalance: null,
      usdmBalance: null,
      ethUsdRate: null,
      walletMenuOpen: false,
      balancesOpen: false,
    };
    renderWalletButtonHost();
    if (walletButtonCallback) walletButtonCallback(null);
  }

  function createWalletMenu(address) {
    const menu = document.createElement('div');
    menu.className =
      'wallet-action-menu' + (walletButtonState.walletMenuOpen ? ' open' : '');

    const actions = [
      { action: 'copy', label: 'Copy wallet address' },
      { action: 'switchName', label: 'Switch primary name' },
      { action: 'disconnect', label: 'Disconnect wallet', danger: true },
    ];

    for (const item of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wallet-action-item' + (item.danger ? ' danger' : '');
      btn.textContent = item.label;
      btn.dataset.action = item.action;
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        walletButtonState.walletMenuOpen = false;
        if (item.action === 'copy') copyWalletAddress(address);
        else if (item.action === 'switchName') {
          window.location.pathname = '/profile';
        } else if (item.action === 'disconnect') {
          disconnectWalletUi();
        } else {
          renderWalletButtonHost();
        }
      });
      menu.appendChild(btn);
    }
    return menu;
  }

  function createBalancePill(eth, usdm, ethUsdRate) {
    const wrap = document.createElement('div');
    wrap.className = 'wallet-balance-wrap';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className =
      'wallet-balance-pill' + (walletButtonState.balancesOpen ? ' open' : '');
    const usd = computeBalanceUsd(eth, usdm, ethUsdRate);
    if (ethUsdRate && usd >= 0) {
      btn.textContent = '$' + usd.toFixed(2);
    } else if (eth != null) {
      btn.textContent = formatBalanceShort(eth) + ' ETH';
    } else {
      btn.textContent = '—';
    }
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      walletButtonState.balancesOpen = !walletButtonState.balancesOpen;
      walletButtonState.walletMenuOpen = false;
      renderWalletButtonHost();
    });
    wrap.appendChild(btn);

    if (walletButtonState.balancesOpen) {
      const dropdown = document.createElement('div');
      dropdown.className = 'wallet-balance-dropdown open';

      const ethRow = document.createElement('div');
      ethRow.className = 'balance-row';
      ethRow.appendChild(Object.assign(document.createElement('span'), { textContent: 'ETH' }));
      ethRow.appendChild(
        Object.assign(document.createElement('span'), {
          textContent: formatBalanceShort(eth || '0') + ' ETH',
        }),
      );
      dropdown.appendChild(ethRow);

      const usdmRow = document.createElement('div');
      usdmRow.className = 'balance-row';
      usdmRow.appendChild(Object.assign(document.createElement('span'), { textContent: 'USDM' }));
      usdmRow.appendChild(
        Object.assign(document.createElement('span'), {
          textContent: formatBalanceShort(usdm || '0') + ' USDM',
        }),
      );
      dropdown.appendChild(usdmRow);

      wrap.appendChild(dropdown);
    }

    return wrap;
  }

  function shortenWalletAddress(address) {
    if (!address || address.length < 10) return address || '';
    return address.slice(0, 6) + '...' + address.slice(-4);
  }

  function renderWalletButtonHost() {
    const host = document.getElementById('not-ens-wallet-btn-host');
    if (!host) return false;

    ensureWalletClickListener();
    host.innerHTML = '';
    const {
      address,
      connecting,
      walletName,
      walletIcon,
      ethBalance,
      usdmBalance,
      ethUsdRate,
    } = walletButtonState;

    if (address) {
      const cluster = document.createElement('div');
      cluster.className = 'wallet-header-cluster';

      if (ethBalance != null) {
        cluster.appendChild(createBalancePill(ethBalance, usdmBalance, ethUsdRate));
      }

      const wrap = document.createElement('div');
      wrap.className = 'wallet-connected-wrap';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        'wallet-btn connected' + (walletButtonState.walletMenuOpen ? ' open' : '');
      btn.appendChild(createWalletIcon(walletName, walletIcon));
      const label = document.createElement('span');
      label.className = 'wallet-btn-label';
      label.textContent = shortenWalletAddress(address);
      btn.appendChild(label);
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        walletButtonState.walletMenuOpen = !walletButtonState.walletMenuOpen;
        walletButtonState.balancesOpen = false;
        renderWalletButtonHost();
      });

      wrap.appendChild(btn);
      wrap.appendChild(createWalletMenu(address));
      cluster.appendChild(wrap);
      host.appendChild(cluster);
      return true;
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wallet-btn';
    btn.textContent = connecting ? 'Connecting...' : 'Connect Wallet';
    btn.disabled = Boolean(connecting);
    btn.addEventListener('click', onWalletButtonClick);
    host.appendChild(btn);
    return true;
  }

  async function onWalletButtonClick() {
    if (walletButtonState.connecting || walletButtonState.address) return;

    walletButtonState.connecting = true;
    renderWalletButtonHost();

    try {
      const uuid = await showWalletPickerModal();
      if (!uuid) {
        walletButtonState.connecting = false;
        renderWalletButtonHost();
        return;
      }

      const result = await window.notEnsWeb3.connectWallet(uuid);
      const info = getWalletDisplayInfo(uuid);
      walletButtonState = {
        ...walletButtonState,
        address: result.address,
        connecting: false,
        walletName: info.name,
        walletIcon: info.icon,
      };
      renderWalletButtonHost();
      if (walletButtonCallback) walletButtonCallback(result);
    } catch (error) {
      walletButtonState.connecting = false;
      renderWalletButtonHost();
      if (walletButtonCallback) {
        walletButtonCallback({ error: String(error?.message || error) });
      }
    }
  }

  async function mountWalletButton(callback) {
    walletButtonCallback = typeof callback === 'function' ? callback : null;

    for (let attempt = 0; attempt < 40; attempt++) {
      if (renderWalletButtonHost()) break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    let address = null;
    let chainId = 1;
    for (let attempt = 0; attempt < 6; attempt++) {
      await window.notEnsWeb3.initWallet();
      if (attempt > 0) {
        await pollWalletDiscovery(250);
        const savedUuid = window.localStorage.getItem(WALLET_STORAGE_KEY);
        if (savedUuid) {
          try {
            setSelectedProvider(savedUuid);
          } catch (_) {
            // Wallet may announce slightly after page load.
          }
        }
      }
      address = await window.notEnsWeb3.getConnectedAddress();
      if (address) {
        chainId = (await window.notEnsWeb3.getConnectedChainId()) ?? 1;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 150));
    }

    if (address) {
      const savedUuid = window.localStorage.getItem(WALLET_STORAGE_KEY);
      const info = getWalletDisplayInfo(savedUuid);
      walletButtonState = {
        ...walletButtonState,
        address,
        connecting: false,
        walletName: info.name,
        walletIcon: info.icon,
      };
      renderWalletButtonHost();
    }
  }

  window.notEnsWeb3 = {
    async initWallet() {
      initWalletDiscovery();
      const savedUuid = window.localStorage.getItem(WALLET_STORAGE_KEY);
      if (!savedUuid) {
        selectedProvider = null;
        return;
      }
      await waitForSavedWallet(savedUuid, 800);
      try {
        setSelectedProvider(savedUuid);
      } catch (_) {
        selectedProvider = null;
      }
    },

    async listWalletProviders(refresh) {
      await pollWalletDiscovery(refresh ? 500 : 300);
      return listDiscoveredWalletInfos();
    },

    async pickWallet() {
      return await showWalletPickerModal();
    },

    mountWalletButton(callback) {
      return mountWalletButton(callback);
    },

    syncWalletButtonHost() {
      return renderWalletButtonHost();
    },

    setWalletBalances(eth, usdm, ethUsdRate) {
      walletButtonState.ethBalance = eth ?? null;
      walletButtonState.usdmBalance = usdm ?? null;
      walletButtonState.ethUsdRate = ethUsdRate ?? null;
      return renderWalletButtonHost();
    },

    async connectWallet(providerUuid) {
      if (!providerUuid) {
        throw new Error('Select a wallet to connect');
      }
      await pollWalletDiscovery(150);
      selectedProvider = null;
      setSelectedProvider(providerUuid);
      window.localStorage.setItem(WALLET_STORAGE_KEY, providerUuid);

      const ethereum = selectedProvider;
      if (!ethereum) throw new Error('No wallet found. Install a Web3 wallet.');
      const provider = new (getEthers().BrowserProvider)(ethereum);
      await provider.send('eth_requestAccounts', []);
      const signer = await provider.getSigner();
      const address = await signer.getAddress();
      const network = await provider.getNetwork();
      return { address, chainId: Number(network.chainId) };
    },

    disconnectWallet() {
      selectedProvider = null;
      window.localStorage.removeItem(WALLET_STORAGE_KEY);
    },

    async getConnectedAddress() {
      const savedUuid = window.localStorage.getItem(WALLET_STORAGE_KEY);
      if (!savedUuid) return null;
      const ethereum = getActiveProvider();
      if (!ethereum) return null;
      try {
        const accounts = await ethereum.request({ method: 'eth_accounts' });
        return accounts.length > 0 ? accounts[0] : null;
      } catch (_) {
        return null;
      }
    },

    async getConnectedChainId() {
      const ethereum = getActiveProvider();
      if (!ethereum) return null;
      try {
        const chainId = await ethereum.request({ method: 'eth_chainId' });
        return Number(chainId);
      } catch (_) {
        return null;
      }
    },

    async readContract(contractAddress, abi, method, args) {
      const provider = await getReadProvider();
      const contract = contractAt(contractAddress, abi, provider);
      const fn = resolveContractFunction(contract, method);
      const result = await fn(...(args || []));
      return normalizeResult(result);
    },

    async writeContract(contractAddress, abi, method, args, valueWei) {
      const provider = await browserProvider();
      const signer = await provider.getSigner();
      const contract = contractAt(contractAddress, abi, signer);
      const fn = resolveContractFunction(contract, method);
      const overrides = {};
      if (valueWei && valueWei !== '0') {
        overrides.value = BigInt(valueWei);
      }
      const tx = await fn(...(args || []), overrides);
      const receipt = await tx.wait();
      return { hash: tx.hash, receipt: serializeReceipt(receipt) };
    },

    async sendEth(to, amountEth) {
      const provider = await browserProvider();
      const signer = await provider.getSigner();
      const tx = await signer.sendTransaction({
        to,
        value: getEthers().parseEther(String(amountEth)),
      });
      const receipt = await tx.wait();
      return { hash: tx.hash, receipt: serializeReceipt(receipt) };
    },

    ensNormalize(label) {
      try {
        return getEnsNormalize().ens_normalize(label);
      } catch (e) {
        throw new Error('Invalid label: ' + e.message);
      }
    },

    randomSecret() {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      return '0x' + Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
    },

    async makeCommitment(contractAddress, abi, label, owner, secret) {
      return await this.readContract(contractAddress, abi, 'makeCommitment', [label, owner, secret]);
    },

    formatEther(wei) {
      return getEthers().formatEther(wei);
    },

    parseEther(eth) {
      return getEthers().parseEther(String(eth)).toString();
    },

    async fetchEthUsdPrice() {
      const response = await fetch(
        'https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd',
      );
      if (!response.ok) {
        throw new Error('Failed to fetch ETH/USD price');
      }
      const data = await response.json();
      const price = data?.ethereum?.usd;
      return typeof price === 'number' ? price : null;
    },

    async getWalletBalances(address) {
      const readProv = await getReadProvider();
      const ethWei = await readProv.getBalance(address);
      const eth = getEthers().formatEther(ethWei);

      let usdm = '0';
      try {
        const megaProv = megaProvider();
        const usdmAbi = ['function balanceOf(address owner) view returns (uint256)'];
        const contract = contractAt(MEGA_USDM, usdmAbi, megaProv);
        const bal = await contract.balanceOf(address);
        usdm = getEthers().formatEther(bal);
      } catch (_) {
        usdm = '0';
      }

      return { eth, usdm };
    },

    async readContractOnRpc(rpcUrl, contractAddress, abi, method, args) {
      const provider = rpcProvider(rpcUrl);
      const contract = contractAt(contractAddress, abi, provider);
      const fn = resolveContractFunction(contract, method);
      const result = await fn(...(args || []));
      return normalizeResult(result);
    },

    async writeContractOnChain(
      chainId,
      contractAddress,
      abi,
      method,
      args,
      valueWei,
    ) {
      return await sendContractTx(
        chainId,
        contractAddress,
        abi,
        method,
        args,
        valueWei,
      );
    },

    async checkNamebaseAvailability(tld, label) {
      try {
        const tldNamehash = await this._resolveNamebaseTldNamehash(tld);
        if (!tldNamehash) {
          const tldKey = String(tld).toLowerCase();
          const hint =
            tldKey === 'xns'
              ? '".xns" is an XNS namespace, not a Handshake TLD. Try coin, nft, web3, etc.'
              : 'TLD not found on HNS.ID. Try another TLD or register at hns.id';
          return {
            available: false,
            error: hint,
          };
        }

        const sldNamehash = await this._computeNamebaseSldNamehash(
          tldNamehash,
          label,
        );
        const sldExists = await this.readContractOnRpc(
          OPTIMISM_RPC_URL,
          NAMEBASE_SLD,
          namebaseSldAbi,
          'exists',
          [BigInt(sldNamehash).toString()],
        );

        let priceEth = null;
        try {
          const pricePerDay = await this.readContractOnRpc(
            OPTIMISM_RPC_URL,
            NAMEBASE_REGISTRATION_MANAGER,
            namebaseRegistrationManagerAbi,
            'getRenewalPricePerDay',
            [
              '0x0000000000000000000000000000000000000000',
              tldNamehash,
              label,
              365,
            ],
          );
          if (pricePerDay != null) {
            const totalWei = BigInt(pricePerDay) * 365n;
            priceEth = getEthers().formatEther(totalWei);
          }
        } catch (_) {
          // Price varies by TLD; registration happens on hns.id.
        }

        return {
          available: sldExists !== true,
          priceEth,
        };
      } catch (error) {
        return {
          available: false,
          error: error.message || String(error),
        };
      }
    },

    async resolveNamebase(fullName) {
      const parts = String(fullName).trim().toLowerCase().split('.');
      if (parts.length < 2) return null;
      const label = parts[0];
      const tld = parts.slice(1).join('.');
      const result = await this.checkNamebaseAvailability(tld, label);
      if (result.available) return null;
      return null;
    },

    async getNamebaseOwnedNames(wallet) {
      return [];
    },

    async _resolveNamebaseTldNamehash(tld) {
      const key = String(tld).toLowerCase();
      if (tldNamehashCache.has(key)) return tldNamehashCache.get(key);

      const ethers = getEthers();
      const candidate = computeNamebaseTldNamehash(ethers, key);
      const provider = optimismProvider();
      const contract = new ethers.Contract(
        NAMEBASE_TLD,
        namebaseTldAbi,
        provider,
      );

      try {
        const resolved = await contract.name(candidate);
        if (String(resolved).toLowerCase() === key) {
          tldNamehashCache.set(key, candidate);
          return candidate;
        }
      } catch (_) {
        // Fall through to null.
      }
      return null;
    },

    async _computeNamebaseSldNamehash(parentNamehash, label) {
      return computeNamebaseNamehash(getEthers(), parentNamehash, label);
    },

    async checkMegaAvailability(label) {
      try {
        const normalized = getEnsNormalize().ens_normalize(label);
        const tokenId = await this._computeMegaTokenId(normalized);
        const open = await this.readContractOnRpc(
          MEGAETH_RPC_URL,
          MEGA_NAMES,
          megaNamesAbi,
          'registrationOpen',
          [],
        );
        if (open !== true) {
          return { available: false, error: 'MegaNames registration is closed' };
        }

        const record = await this.readContractOnRpc(
          MEGAETH_RPC_URL,
          MEGA_NAMES,
          megaNamesAbi,
          'records',
          [tokenId],
        );
        const recordLabel = Array.isArray(record) ? record[0] : record?.label;
        const expiresAt = Array.isArray(record)
          ? Number(record[2])
          : Number(record?.expiresAt ?? 0);

        let available = true;
        if (recordLabel && String(recordLabel).length > 0) {
          const provider = megaProvider();
          const block = await provider.getBlock('latest');
          const now = Number(block.timestamp);
          available = now > expiresAt + MEGA_GRACE_PERIOD;
        }

        const baseFee = await this.readContractOnRpc(
          MEGAETH_RPC_URL,
          MEGA_NAMES,
          megaNamesAbi,
          'calculateFee',
          [normalized.length, 1],
        );
        let premium = 0n;
        if (recordLabel && String(recordLabel).length > 0) {
          premium = BigInt(
            await this.readContractOnRpc(
              MEGAETH_RPC_URL,
              MEGA_NAMES,
              megaNamesAbi,
              'currentPremium',
              [tokenId],
            ),
          );
        }
        const totalFee = BigInt(baseFee) + premium;
        const priceUsdm = getEthers().formatEther(totalFee);

        return { available, priceUsdm };
      } catch (error) {
        return {
          available: false,
          error: error.message || String(error),
        };
      }
    },

    async registerMegaName(label, owner) {
      const normalized = getEnsNormalize().ens_normalize(label);
      const availability = await this.checkMegaAvailability(normalized);
      if (!availability.available) {
        throw new Error(availability.error || 'Name is not available');
      }

      const feeWei = getEthers().parseEther(String(availability.priceUsdm)).toString();
      const approveCall = encodeContractCall(MEGA_USDM, erc20Abi, 'approve', [
        MEGA_NAMES,
        feeWei,
      ]);
      const registerCall = encodeContractCall(MEGA_NAMES, megaNamesAbi, 'register', [
        normalized,
        owner,
        1,
      ]);

      if (await supportsAtomicBatch(MEGAETH_CHAIN_ID, owner)) {
        await sendWalletCallsBatch(
          MEGAETH_CHAIN_ID,
          owner,
          [approveCall, registerCall],
          true,
        );
        return;
      }

      await sendContractTx(
        MEGAETH_CHAIN_ID,
        MEGA_USDM,
        erc20Abi,
        'approve',
        [MEGA_NAMES, feeWei],
        '0',
      );
      await sendContractTx(
        MEGAETH_CHAIN_ID,
        MEGA_NAMES,
        megaNamesAbi,
        'register',
        [normalized, owner, 1],
        '0',
      );
    },

    async resolveMega(fullName) {
      const parts = String(fullName).trim().toLowerCase().split('.');
      if (parts.length < 2 || parts[parts.length - 1] !== 'mega') return null;
      const label = parts.slice(0, -1).join('.');
      const normalized = getEnsNormalize().ens_normalize(label);
      const tokenId = await this._computeMegaTokenId(normalized);
      const address = await this.readContractOnRpc(
        MEGAETH_RPC_URL,
        MEGA_NAMES,
        megaNamesAbi,
        'addr',
        [tokenId],
      );
      if (!address || address === '0x0000000000000000000000000000000000000000') {
        return null;
      }
      return String(address);
    },

    async getMegaOwnedName(wallet) {
      const name = await this.readContractOnRpc(
        MEGAETH_RPC_URL,
        MEGA_NAMES,
        megaNamesAbi,
        'getName',
        [wallet],
      );
      return name ? String(name) : null;
    },

    async getEnsPrimaryName(wallet) {
      try {
        const node = ensReverseNode(wallet);
        const resolverAddr = await this.readContract(
          ENS_REGISTRY,
          ensRegistryAbi,
          'resolver',
          [node],
        );
        const ethers = getEthers();
        if (
          !resolverAddr ||
          String(resolverAddr).toLowerCase() === ethers.ZeroAddress.toLowerCase()
        ) {
          return null;
        }
        const name = await this.readContract(
          resolverAddr,
          ensResolverAbi,
          'name',
          [node],
        );
        if (!name || String(name).length === 0) return null;
        return String(name);
      } catch (_) {
        return null;
      }
    },

    async verifyEnsOwner(ensName, wallet) {
      try {
        const node = ensNamehash(ensName);
        const owner = await this.readContract(ENS_REGISTRY, ensRegistryAbi, 'owner', [node]);
        return String(owner).toLowerCase() === String(wallet).toLowerCase();
      } catch (_) {
        return false;
      }
    },

    async getEnsTextRecords(ensName) {
      const fromApi = await lookupEnsRecords(ensName);
      if (Object.keys(fromApi).length > 0) {
        return fromApi;
      }

      try {
        const node = ensNamehash(ensName);
        const resolverAddr = await this.readContract(
          ENS_REGISTRY,
          ensRegistryAbi,
          'resolver',
          [node],
        );
        const ethers = getEthers();
        if (
          !resolverAddr ||
          String(resolverAddr).toLowerCase() === ethers.ZeroAddress.toLowerCase()
        ) {
          return {};
        }

        const allKeys = uniqueKeys([...MIGRATION_TEXT_KEYS]);
        const records = {};
        for (const key of allKeys) {
          try {
            const val = await this.readContract(resolverAddr, ensResolverAbi, 'text', [
              node,
              key,
            ]);
            if (val != null && String(val).length > 0) {
              records[key] = String(val);
            }
          } catch (_) {
            // Skip missing keys.
          }
        }
        return records;
      } catch (_) {
        return {};
      }
    },

    async getServiceTextRecords(serviceId, fullName) {
      if (serviceId === 'mega') {
        const apiRecords = await lookupMegaTextRecords(fullName);
        if (Object.keys(apiRecords).length > 0) {
          return apiRecords;
        }
        try {
          const parts = String(fullName).trim().toLowerCase().split('.');
          if (parts.length < 2 || parts[parts.length - 1] !== 'mega') {
            return {};
          }
          const label = parts.slice(0, -1).join('.');
          const normalized = getEnsNormalize().ens_normalize(label);
          const tokenId = await this._computeMegaTokenId(normalized);
          return await collectTextRecords({
            contractAddress: MEGA_NAMES,
            abi: megaNamesAbi,
            tokenId,
            readFn: (addr, abi, method, args) =>
              this.readContractOnRpc(MEGAETH_RPC_URL, addr, abi, method, args),
          });
        } catch (_) {
          return {};
        }
      }

      const contract = weiGnsContractAddress(serviceId);
      if (!contract) {
        return {};
      }
      try {
        const tokenId = await this.readContract(contract, weiNamesAbi, 'computeId', [fullName]);
        return await collectTextRecords({
          contractAddress: contract,
          abi: weiNamesAbi,
          tokenId,
          readFn: (addr, abi, method, args) =>
            this.readContract(addr, abi, method, args),
        });
      } catch (_) {
        return {};
      }
    },

    async setServiceTextRecords(serviceId, fullName, recordEntries) {
      const entries = Array.isArray(recordEntries)
        ? recordEntries.map((pair) => [String(pair[0]), String(pair[1])])
        : Object.entries(recordEntries || {});
      if (entries.length === 0) return { copied: 0 };

      if (serviceId === 'mega') {
        const parts = String(fullName).trim().toLowerCase().split('.');
        const label = parts.slice(0, -1).join('.');
        const normalized = getEnsNormalize().ens_normalize(label);
        const tokenId = await this._computeMegaTokenId(normalized);
        let copied = 0;
        for (const [key, value] of entries) {
          await this.writeContractOnChain(
            MEGAETH_CHAIN_ID,
            MEGA_NAMES,
            megaNamesAbi,
            'setText',
            [tokenId, key, String(value)],
            '0',
          );
          copied += 1;
        }
        return { copied };
      }

      const contract = weiGnsContractAddress(serviceId);
      if (!contract) {
        throw new Error('Service does not support text records: ' + serviceId);
      }
      const tokenId = await this.readContract(contract, weiNamesAbi, 'computeId', [fullName]);
      let copied = 0;
      for (const [key, value] of entries) {
        await this.writeContract(contract, weiNamesAbi, 'setText', [
          tokenId,
          key,
          String(value),
        ]);
        copied += 1;
      }
      return { copied };
    },

    async _computeMegaTokenId(label) {
      const ethers = getEthers();
      const labelHash = ethers.keccak256(ethers.toUtf8Bytes(label));
      const packed = ethers.solidityPacked(
        ['bytes32', 'bytes32'],
        [MEGA_NODE, labelHash],
      );
      const namehash = ethers.keccak256(packed);
      return BigInt(namehash).toString();
    },
  };

  function normalizeResult(result) {
    if (result === null || result === undefined) return result;
    if (typeof result === 'bigint') return result.toString();
    if (Array.isArray(result)) return result.map(normalizeResult);
    if (typeof result === 'object' && result.toString) {
      const str = result.toString();
      if (str !== '[object Object]') return str;
    }
    return result;
  }

  function serializeReceipt(receipt) {
    return {
      hash: receipt.hash,
      status: receipt.status,
      blockNumber: receipt.blockNumber,
    };
  }

  function computeNamebaseLabelHash(ethers, label) {
    return ethers.keccak256(ethers.solidityPacked(['string'], [label]));
  }

  function computeNamebaseNamehash(ethers, parentHash, label) {
    const labelHash = computeNamebaseLabelHash(ethers, label);
    return ethers.keccak256(
      ethers.solidityPacked(['bytes32', 'bytes32'], [parentHash, labelHash]),
    );
  }

  function computeNamebaseTldNamehash(ethers, tld) {
    return computeNamebaseNamehash(ethers, ethers.ZeroHash, tld);
  }

  initWalletDiscovery();
})();
