import { useState } from "react";
import { FileCheck2, Download, ScrollText } from "lucide-react";
import { Dashboard, Enrollment, lorPrice } from "@pocket/shared";
import { toast } from "sonner";
import { Button, Empty, Go, date, money } from "./ui";
import { act, api, client, useConfig } from "./api";
import { download } from "./Dashboard";
type Order = { order: string; amount: number; mode: string; key: string };
function Checkout({ e, lor = false }: { e: Enrollment; lor?: boolean }) {
  const price = lor ? lorPrice : e.program.price;
  const title = lor ? "Letter of recommendation" : "Verified certificate";
  const [order, set] = useState<Order>(),
    [waiting, busy] = useState(false);
  const { data: config } = useConfig();
  if (!lor && price === 0)
    return (
      <div className="card stack">
        <span className="tag">Free certificate</span>
        <h3>{e.program.title}</h3>
        <p>All tasks passed. Your verified certificate is included.</p>
        <Button
          disabled={waiting}
          onClick={() =>
            act(async () => {
              busy(true);
              try {
                await api("/payments/free/" + e.id, {});
              } finally {
                busy(false);
              }
            }, "Your certificate is ready")
          }
        >
          Claim free certificate
        </Button>
      </div>
    );
  if (config?.billing === "disabled")
    return (
      <p>
        {title} checkout is currently unavailable. Your results remain
        accessible.
      </p>
    );
  async function start() {
    busy(true);
    try {
      if (config?.testPayments)
        toast.info(
          "Razorpay test checkout. No real certificate will be issued.",
        );
      const o = await api<Order>("/payments/order/" + e.id, {
        product: lor ? "LOR" : "CERTIFICATE",
      });
      if (o.amount !== price)
        throw Error(
          "The saved order price differs from the current price. Please contact support before paying.",
        );
      if (o.mode === "local") {
        set(o);
        return;
      }
      const w = window as any;
      if (!w.Razorpay)
        await new Promise((ok, fail) => {
          const s = document.createElement("script");
          s.src = "https://checkout.razorpay.com/v1/checkout.js";
          s.onload = ok;
          s.onerror = () => fail(Error("Could not load checkout"));
          document.head.append(s);
        });
      const checkout = new w.Razorpay({
        key: o.key,
        order_id: o.order,
        amount: o.amount,
        currency: "INR",
        name: "PocketInternz",
        description: e.program.title + " · " + title,
        handler: (data: unknown) =>
          act(async () => {
            const r = await api<{ pending?: boolean; failed?: boolean }>(
              "/payments/confirm",
              data,
            );
            if (r.failed) throw Error("Payment failed");
            toast.success(
              r.pending ? "Waiting for capture" : "Payment verified",
            );
          }, ""),
      });
      checkout.on("payment.failed", () => {
        toast.error("Payment failed. Retry using the same order.");
        client.invalidateQueries();
      });
      checkout.open();
    } finally {
      busy(false);
    }
  }
  return (
    <div className="card stack">
      {config?.testPayments && (
        <strong>Razorpay test mode. Documents have no credential value.</strong>
      )}
      <div className="row">
        <div className="flex items-center gap-3">
          <span className="tile indigo">
            {lor ? <ScrollText /> : <FileCheck2 />}
          </span>
          <div>
            <small className="muted">{e.program.title}</small>
            <h3>{title}</h3>
          </div>
        </div>
        <h2>{money(price)}</h2>
      </div>
      <p>
        {lor
          ? "Optional add-on for certificate holders. This personalized PDF recommends you based on your assessed project work."
          : "All tasks passed. Your results remain free. After purchase you can add a letter of recommendation for " +
            money(lorPrice) +
            " (" +
            money(price + lorPrice) +
            " total)."}
      </p>
      {order ? (
        <>
          <strong>Local simulation · No money will be charged</strong>
          <div className="row">
            {["captured", "failed"].map((outcome) => (
              <Button
                key={outcome}
                variant={outcome === "failed" ? "outline" : "default"}
                onClick={() =>
                  act(async () => {
                    await api("/payments/local", {
                      order: order.order,
                      outcome,
                    });
                    set(undefined);
                  }, "Local payment " + outcome)
                }
              >
                Simulate {outcome === "failed" ? "failure" : "success"}
              </Button>
            ))}
          </div>
        </>
      ) : (
        <Button disabled={waiting} onClick={() => act(start, "")}>
          {lor ? "Add LOR" : "Get certificate"} · {money(price)}
        </Button>
      )}
    </div>
  );
}
export function Billing({ d, page }: { d: Dashboard; page: string }) {
  const eligible = d.enrollments.filter(
    (e) =>
      e.status === "COMPLETED" &&
      !d.certificates.some((c) => c.enrollment_id === e.id),
  );
  return (
    <>
      {eligible
        .filter((e) => page !== "payments" || e.program.price > 0)
        .map((e) => (
          <Checkout key={e.id} e={e} />
        ))}
      {page === "payments" ? (
        d.payments.length ? (
          d.payments.map((p) => (
            <div className="card stack" key={p.id}>
              <b>
                {p.title} ·{" "}
                {p.product === "LOR"
                  ? "Letter of recommendation"
                  : "Certificate"}{" "}
                · {money(p.amount)} · {p.status}
              </b>
              <p>
                {p.provider_id} · {date(p.created_at)}
              </p>
              <Button
                variant="outline"
                onClick={() =>
                  act(
                    () => download("/payments/receipt/" + p.id, "receipt.json"),
                    "",
                  )
                }
              >
                Download receipt
              </Button>
            </div>
          ))
        ) : (
          <Empty>No payments yet.</Empty>
        )
      ) : d.certificates.length ? (
        d.certificates.map((c) => {
          const e = d.enrollments.find((e) => e.id === c.enrollment_id);
          return (
            <div key={c.credential} className="card stack">
              <h3>{c.title}</h3>
              <p>
                {c.credential} · {c.status}
              </p>
              <div className="row">
                <Go to={"/verify/" + c.credential}>View credential</Go>
                {c.status === "VERIFIED" && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      act(
                        () =>
                          download(
                            "/certificate/" + c.credential,
                            c.credential + ".pdf",
                          ),
                        "",
                      )
                    }
                  >
                    <Download size={17} />
                    Download certificate
                  </Button>
                )}
              </div>
              {e &&
                c.status === "VERIFIED" &&
                (e.lor_refunded ? (
                  <p>Recommendation payment refunded</p>
                ) : e.lor_available ? (
                  <Button
                    variant="outline"
                    onClick={() =>
                      act(
                        () =>
                          download(
                            "/letters/lor/" + e.id,
                            "PocketInternz-LOR.pdf",
                          ),
                        "",
                      )
                    }
                  >
                    <Download size={17} />
                    Download LOR
                  </Button>
                ) : (
                  <Checkout e={e} lor />
                ))}
            </div>
          );
        })
      ) : (
        !eligible.length && (
          <Empty>
            Complete a program to unlock its optional verified certificate.
          </Empty>
        )
      )}
    </>
  );
}
