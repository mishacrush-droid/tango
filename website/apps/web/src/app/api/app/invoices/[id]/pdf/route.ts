import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { draftInvoices, sequestres, clients, users } from "@tango/db";
import {
  buildApiErrorResponse,
  getCurrentUser,
  getInitializedService,
} from "@/lib/server";

export const dynamic = "force-dynamic";

/**
 * Generates a real, standards-compliant PDF 1.4 document in memory with the mandatory
 * "DRAFT — Stage 1 demo; not a certified electronic invoice." banner.
 */
function generateDraftInvoicePdfBuffer(params: {
  invoiceNumber: string;
  issueDateIso: string;
  dueDateIso: string;
  freelancerName: string;
  freelancerBusiness: string;
  freelancerSiret: string;
  clientName: string;
  clientCompany: string;
  projectTitle: string;
  amountEurFormatted: string;
  lineItems: Array<{ description: string; totalEur: string }>;
}): Buffer {
  const escapePdfText = (input: string) =>
    input
      .replace(/€/g, "EUR")
      .replace(/œ/g, "oe")
      .replace(/Œ/g, "OE")
      .replace(/æ/g, "ae")
      .replace(/Æ/g, "AE")
      .replace(/[\u00A0\u202F]/g, " ")
      .replace(/[—–]/g, "-")
      .replace(/[«»“”]/g, '"')
      .replace(/[’‘]/g, "'")
      .replace(/…/g, "...")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)");

  const lines = [
    "BT",
    "/F1 11 Tf",
    "50 780 Td",
    "(FACTURE PROFORMA - MODE TEST / PROFORMA INVOICE - TEST MODE) Tj",
    "0 -18 Td",
    "(Document preparatoire non fiscal ; hors flux certifie Plateforme Agreee.) Tj",
    "/F1 16 Tf",
    "0 -32 Td",
    `(TANGO SEQUESTRE - PROFORMA ${escapePdfText(params.invoiceNumber)}) Tj`,
    "/F1 10 Tf",
    "0 -26 Td",
    `(Date d'emission : ${escapePdfText(params.issueDateIso)}   |   Echeance indicative : ${escapePdfText(params.dueDateIso)}) Tj`,
    "0 -24 Td",
    `(Emetteur Freelance : ${escapePdfText(params.freelancerName)} - ${escapePdfText(params.freelancerBusiness)} (SIRET: ${escapePdfText(params.freelancerSiret)})) Tj`,
    "0 -16 Td",
    `(Destinataire Client : ${escapePdfText(params.clientName)} - ${escapePdfText(params.clientCompany)}) Tj`,
    "0 -24 Td",
    `(Projet Sequestre : ${escapePdfText(params.projectTitle)}) Tj`,
    "0 -26 Td",
    "(----------------------------------------------------------------------------------) Tj",
  ];

  for (const item of params.lineItems) {
    lines.push("0 -18 Td");
    lines.push(
      `(${escapePdfText(item.description.slice(0, 62))}  -  ${escapePdfText(
        item.totalEur
      )}) Tj`
    );
  }

  lines.push(
    "0 -26 Td",
    "(----------------------------------------------------------------------------------) Tj",
    "/F1 13 Tf",
    "0 -22 Td",
    `(MONTANT TOTAL DU PRINCIPAL : ${escapePdfText(params.amountEurFormatted)}) Tj`,
    "/F1 9 Tf",
    "0 -28 Td",
    "(Mention : Etat proforma synchronise avec l'accord Tango Sequestre.) Tj",
    "0 -14 Td",
    "(Ce document ne constitue pas une facture electronique certifiee Factur-X / Plateforme Agreee.) Tj",
    "ET"
  );

  const streamContent = lines.join("\n");
  const objects: string[] = [];

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  objects.push(
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 595 842] /Contents 5 0 R >>\nendobj\n"
  );
  objects.push(
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
  );
  objects.push(
    `5 0 obj\n<< /Length ${Buffer.byteLength(
      streamContent,
      "utf8"
    )} >>\nstream\n${streamContent}\nendstream\nendobj\n`
  );

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }

  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${
    objects.length + 1
  } /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(pdf, "utf8");
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Non authentifié / Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const service = await getInitializedService();

    const [inv] = await service.db
      .select()
      .from(draftInvoices)
      .where(eq(draftInvoices.id, id));

    if (!inv || (inv.freelancerId !== user.id && user.role !== "OPS")) {
      return NextResponse.json(
        { ok: false, error: "Facture brouillon introuvable" },
        { status: 403 }
      );
    }

    const [issuer] =
      inv.freelancerId === user.id
        ? [user]
        : await service.db
            .select()
            .from(users)
            .where(eq(users.id, inv.freelancerId));

    const [seq] = await service.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, inv.sequestreId));
    const [client] = seq
      ? await service.db
          .select()
          .from(clients)
          .where(eq(clients.id, seq.clientId))
      : [undefined];

    const freelancerName = issuer?.displayName ?? user.displayName;
    const freelancerBusiness =
      issuer?.businessName || issuer?.displayName || freelancerName;
    const freelancerSiret = issuer?.siret || "Non renseigne";

    const pdfBuffer = generateDraftInvoicePdfBuffer({
      invoiceNumber: inv.invoiceNumber,
      issueDateIso: inv.issueDateIso,
      dueDateIso: inv.dueDateIso,
      freelancerName,
      freelancerBusiness,
      freelancerSiret,
      clientName: client?.name ?? "Client",
      clientCompany: client?.companyName ?? "Societe",
      projectTitle: seq?.title ?? "Projet Sequestre",
      amountEurFormatted: `${(inv.amountCents / 100).toFixed(2)} EUR`,
      lineItems: inv.lineItemsJson.map((li) => ({
        description: li.description,
        totalEur: `${(li.totalAmountCents / 100).toFixed(2)} EUR`,
      })),
    });

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${inv.invoiceNumber}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return buildApiErrorResponse(err, "Failed to generate draft invoice PDF");
  }
}
