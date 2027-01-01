
const ADDRESSES = {
  usdtpoly: {
    label: "USDT POLYGON",
    address: "0x408cb553DbEDDE4A1E0cdd60dc279bF8227F873E"
  },
  ltc: {
    label: "LITECOIN",
    address: "ltc1qhqspa96me4gtgxjf2mujgr79s5e3pq5k9axzx3"
  },
  usdtbep20: {
    label: "USDT BEP20",
    address: "0x408cb553DbEDDE4A1E0cdd60dc279bF8227F873E"
  }
};

const UPI_ID = "lavish122@fam";

const QR_IMAGES = {
  usdtpoly: "https://raw.githubusercontent.com/crazervazy/discord-app-payment/main/qr/Usdtpoly.png.jpg",
  usdtbep20: "https://raw.githubusercontent.com/crazervazy/discord-app-payment/main/qr/Usdtbep20.png.jpg",
  ltc: "https://raw.githubusercontent.com/crazervazy/discord-app-payment/main/qr/Ltc.png.jpg",
  qr: "https://raw.githubusercontent.com/crazervazy/discord-app-payment/main/qr/Upi.png.png"
};

const commands = [
  { name: "usdtpoly", description: "Show Polygon USDT address and QR", integration_types: [0, 1], contexts: [0, 1, 2] },
  { name: "ltc", description: "Show Litecoin address and QR", integration_types: [0, 1], contexts: [0, 1, 2] },
  { name: "usdtbep20", description: "Show BEP20 USDT address and QR", integration_types: [0, 1], contexts: [0, 1, 2] },
  { name: "qr", description: "Show UPI ID and QR", integration_types: [0, 1], contexts: [0, 1, 2] }
];

function hexToBytes(hex) {
  return new Uint8Array(hex.match(/.{2}/g).map(x => parseInt(x, 16)));
}

async function verify(request, publicKey) {
  const signature = request.headers.get("X-Signature-Ed25519");
  const timestamp = request.headers.get("X-Signature-Timestamp");

  if (!signature || !timestamp) return false;

  try {
    const key = await crypto.subtle.importKey(
      "raw",
      hexToBytes(publicKey),
      { name: "Ed25519" },
      false,
      ["verify"]
    );

    const body = await request.clone().text();

    return await crypto.subtle.verify(
      "Ed25519",
      key,
      hexToBytes(signature),
      new TextEncoder().encode(timestamp + body)
    );
  } catch {
    return false;
  }
}

function response(data) {
  return new Response(JSON.stringify(data), {
    headers: { "Content-Type": "application/json" }
  });
}

async function registerCommands(env) {
  return await fetch(
    `https://discord.com/api/v10/applications/${env.DISCORD_APPLICATION_ID}/commands`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bot ${env.DISCORD_TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(commands)
    }
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/" && request.method === "GET") {
      return new Response("Discord Payment Bot is running!", {
        status: 200
      });
    }

    if (url.pathname === "/register") {
      if (
        !env.SETUP_SECRET ||
        request.headers.get("Authorization") !== `Bearer ${env.SETUP_SECRET}`
      ) {
        return new Response("Unauthorized", { status: 401 });
      }

      const result = await registerCommands(env);

      return new Response(await result.text(), {
        status: result.status
      });
    }

    if (url.pathname !== "/discord" || request.method !== "POST") {
      return new Response("Not found", { status: 404 });
    }

    if (!await verify(request, env.DISCORD_PUBLIC_KEY)) {
      return new Response("Invalid signature", { status: 401 });
    }

    const interaction = await request.json();

    if (interaction.type === 1) {
      return response({ type: 1 });
    }

    if (interaction.type !== 2) {
      return response({
        type: 4,
        data: { content: "Unsupported command." }
      });
    }

    const name = interaction.data.name;

    // UPI PAYMENT QR
    if (name === "qr") {
      return response({
        type: 4,
        data: {
          content: `**UPI PAYMENT**\nUPI ID: \`${UPI_ID}\``,
          embeds: [{
            title: "SCAN TO PAY - UPI",
            image: {
              url: QR_IMAGES.qr
            }
          }]
        }
      });
    }

    // CRYPTO PAYMENT QR
    const wallet = ADDRESSES[name];
    const qrUrl = QR_IMAGES[name];

    if (!wallet || !qrUrl) {
      return response({
        type: 4,
        data: {
          content: "Unknown command."
        }
      });
    }

    return response({
      type: 4,
      data: {
        content:
          `**${wallet.label}**\n` +
          `Copy wallet address:\n` +
          `\`\`\`\n${wallet.address}\n\`\`\``,
        embeds: [{
          title: `SCAN TO PAY - ${wallet.label}`,
          image: {
            url: qrUrl
          }
        }]
      }
    });
  }
};
