// The privacy notice and the terms, in Italian and English.
//
// These are working drafts written from what the product does: they are not
// legal advice and must be read by a lawyer before the pages go public. Every
// statement about data matches the code (see src/app/security/page.tsx for the
// same facts in product words); change one when the other changes.
import type { Company } from "@/lib/company";

export type LegalLocale = "it" | "en";

export interface LegalSection {
  heading: string;
  paragraphs: string[];
  /** Short items shown as a list after the paragraphs. */
  list?: string[];
}

export interface LegalDoc {
  title: string;
  intro: string;
  sections: LegalSection[];
}

/** What stands in for a detail not filled in yet, so a draft reads as a draft. */
const BLANK: Record<LegalLocale, Record<keyof Omit<Company, "revised">, string>> = {
  it: {
    legalName: "[ragione sociale]",
    vatNumber: "[partita IVA]",
    address: "[sede legale]",
    email: "[email di contatto]",
    privacyEmail: "[email per la privacy]",
    pec: "",
    court: "[foro competente]",
    deletionDays: "[numero di giorni]",
  },
  en: {
    legalName: "[registered name]",
    vatNumber: "[VAT number]",
    address: "[registered office]",
    email: "[contact email]",
    privacyEmail: "[privacy email]",
    pec: "",
    court: "[court town]",
    deletionDays: "[number of days]",
  },
};

function details(company: Company, locale: LegalLocale) {
  const blank = BLANK[locale];
  const pick = (key: keyof typeof blank) => company[key].trim() || blank[key];
  return {
    name: pick("legalName"),
    vat: pick("vatNumber"),
    address: pick("address"),
    email: pick("email"),
    privacyEmail: pick("privacyEmail"),
    pec: company.pec.trim(),
    court: pick("court"),
    days: pick("deletionDays"),
  };
}

export function privacyNotice(locale: LegalLocale, company: Company): LegalDoc {
  const c = details(company, locale);
  if (locale === "it") {
    return {
      title: "Informativa sulla privacy",
      intro: "Questa pagina spiega quali dati personali tratta SpendPilot, perché, per quanto tempo e con chi li condivide, come richiesto dal Regolamento (UE) 2016/679 (GDPR).",
      sections: [
        {
          heading: "Chi tratta i dati",
          paragraphs: [
            `Il titolare del trattamento è ${c.name}, con sede in ${c.address}, partita IVA ${c.vat}.`,
            `Per qualsiasi richiesta sulla privacy si può scrivere a ${c.privacyEmail}${c.pec ? ` o, per posta certificata, a ${c.pec}` : ""}.`,
            "Per i dati che un'azienda cliente inserisce nel proprio spazio di lavoro (per esempio i nomi dei colleghi responsabili di un abbonamento) il titolare è l'azienda cliente, e SpendPilot li tratta per suo conto come responsabile del trattamento.",
          ],
        },
        {
          heading: "Quali dati trattiamo",
          paragraphs: ["Trattiamo solo i dati che servono a far funzionare il servizio:"],
          list: [
            "Dati dell'account: nome, indirizzo email e ruolo nello spazio di lavoro.",
            "Dati dello spazio di lavoro: abbonamenti, spese, fornitori, contratti, budget, richieste di acquisto e i file che vengono caricati (fatture, contratti, estratti conto).",
            "Dati dalla posta collegata, solo se si sceglie di collegarla: dalle ricevute vengono estratti nome del servizio, importo, date, indirizzo dell'account e link per disdire. Il testo delle email non viene salvato.",
            "Dati di pagamento: sono gestiti dal fornitore dei pagamenti. SpendPilot non riceve e non conserva il numero della carta.",
            "Dati tecnici: registro delle attività svolte nello spazio di lavoro, registri del server e statistiche di visita raccolte senza cookie.",
          ],
        },
        {
          heading: "Perché li trattiamo",
          paragraphs: ["Ogni trattamento ha una finalità e una base giuridica:"],
          list: [
            "Fornire il servizio richiesto e assistere chi lo usa: esecuzione del contratto.",
            "Emettere fatture e tenere le scritture obbligatorie: obbligo di legge.",
            "Proteggere il servizio da abusi e migliorarlo: legittimo interesse.",
            "Leggere la casella di posta o inviare dati ad altri strumenti: solo su azione di chi collega quello strumento, che può scollegarlo in ogni momento.",
          ],
        },
        {
          heading: "Lettura automatica e intelligenza artificiale",
          paragraphs: [
            "Quando la lettura automatica è attiva, il contenuto di ricevute, fatture ed estratti conto viene inviato a un fornitore di intelligenza artificiale solo per estrarne i dati, e non viene usato per addestrare modelli. Lo stesso vale per le domande fatte all'assistente.",
            "Ogni dato letto in automatico viene proposto e va confermato da una persona prima di essere registrato. Nessuna decisione che produce effetti su una persona viene presa in modo solo automatico.",
          ],
        },
        {
          heading: "Con chi li condividiamo",
          paragraphs: ["I dati non vengono venduti. Li trattano per nostro conto, ciascuno per la sua parte, questi fornitori:"],
          list: [
            "Vercel: ospita il sito e l'archivio dei file.",
            "Neon: ospita la base dati, nell'Unione Europea (Francoforte).",
            "Clerk: gestisce l'accesso e gli account.",
            "Stripe: gestisce i pagamenti.",
            "Anthropic: lettura automatica dei documenti e assistente, quando sono attivi.",
            "Resend: invio delle email di avviso e dei resoconti.",
            "Google, Microsoft e Slack: solo se si collega la propria casella di posta o il proprio spazio Slack.",
          ],
        },
        {
          heading: "Trasferimenti fuori dall'Unione Europea",
          paragraphs: [
            "Alcuni di questi fornitori hanno sede negli Stati Uniti. Il trasferimento avviene con le garanzie previste dal GDPR: decisioni di adeguatezza della Commissione europea oppure clausole contrattuali tipo.",
          ],
        },
        {
          heading: "Per quanto tempo li conserviamo",
          paragraphs: [
            `I dati restano finché lo spazio di lavoro è attivo. Alla chiusura vengono cancellati entro ${c.days} giorni, salvo quelli che la legge impone di conservare più a lungo (per esempio le fatture emesse).`,
            "I collegamenti a posta e Slack si possono rimuovere in ogni momento dalle impostazioni, e con loro le chiavi di accesso.",
          ],
        },
        {
          heading: "Come li proteggiamo",
          paragraphs: [
            "Le chiavi di accesso a posta e Slack sono cifrate con AES-256. Delle chiavi API viene conservata solo l'impronta. I file si aprono solo da dentro l'applicazione, dopo il controllo dei permessi, e ogni persona vede soltanto ciò che il suo ruolo consente.",
          ],
        },
        {
          heading: "Cookie",
          paragraphs: [
            "Il sito usa solo cookie tecnici: per mantenere l'accesso, ricordare la lingua e il tema scelto. Non usa cookie di profilazione né pubblicitari, e le statistiche di visita sono raccolte senza cookie. Per questo non compare un banner di consenso.",
          ],
        },
        {
          heading: "I tuoi diritti",
          paragraphs: [
            `Puoi chiedere in ogni momento di accedere ai tuoi dati, correggerli, cancellarli, limitarne il trattamento, riceverli in un formato leggibile da un altro sistema, oppure opporti al trattamento, scrivendo a ${c.privacyEmail}. Rispondiamo entro un mese.`,
            "Se ritieni che il trattamento violi la legge puoi presentare reclamo al Garante per la protezione dei dati personali (garanteprivacy.it).",
          ],
        },
        {
          heading: "Modifiche a questa informativa",
          paragraphs: ["Se questa informativa cambia in modo sostanziale lo comunichiamo per email a chi ha un account, prima che la modifica abbia effetto."],
        },
      ],
    };
  }
  return {
    title: "Privacy notice",
    intro: "This page explains which personal data SpendPilot processes, why, for how long and with whom it shares them, as required by Regulation (EU) 2016/679 (GDPR).",
    sections: [
      {
        heading: "Who processes the data",
        paragraphs: [
          `The data controller is ${c.name}, registered office at ${c.address}, VAT number ${c.vat}.`,
          `For any privacy request, write to ${c.privacyEmail}${c.pec ? ` or, by certified mail, to ${c.pec}` : ""}.`,
          "For the data a customer company enters in its own workspace (for example the names of colleagues who own a subscription) the controller is the customer company, and SpendPilot processes them on its behalf as a processor.",
        ],
      },
      {
        heading: "Which data we process",
        paragraphs: ["We process only the data needed to run the service:"],
        list: [
          "Account data: name, email address and role in the workspace.",
          "Workspace data: subscriptions, expenses, suppliers, contracts, budgets, purchase requests and the files that are uploaded (invoices, contracts, statements).",
          "Data from a connected mailbox, only if you choose to connect one: from receipts we extract the service name, amount, dates, account address and cancellation link. The text of emails is not stored.",
          "Payment data: handled by the payment provider. SpendPilot neither receives nor keeps the card number.",
          "Technical data: the register of activity in the workspace, server logs and visit statistics collected without cookies.",
        ],
      },
      {
        heading: "Why we process them",
        paragraphs: ["Every processing has a purpose and a legal basis:"],
        list: [
          "Providing the service and supporting those who use it: performance of the contract.",
          "Issuing invoices and keeping the mandatory records: legal obligation.",
          "Protecting the service from abuse and improving it: legitimate interest.",
          "Reading a mailbox or sending data to other tools: only on the action of whoever connects that tool, who can disconnect it at any time.",
        ],
      },
      {
        heading: "Automatic reading and artificial intelligence",
        paragraphs: [
          "When automatic reading is on, the content of receipts, invoices and statements is sent to an artificial-intelligence provider only to extract their data, and is not used to train models. The same holds for questions put to the assistant.",
          "Every figure read automatically is proposed and must be confirmed by a person before it is recorded. No decision with effects on a person is taken by automated means alone.",
        ],
      },
      {
        heading: "Who we share them with",
        paragraphs: ["Data are never sold. These providers process them on our behalf, each for its own part:"],
        list: [
          "Vercel: hosts the site and the file archive.",
          "Neon: hosts the database, in the European Union (Frankfurt).",
          "Clerk: handles sign-in and accounts.",
          "Stripe: handles payments.",
          "Anthropic: automatic reading of documents and the assistant, when they are on.",
          "Resend: sends alert emails and reports.",
          "Google, Microsoft and Slack: only if you connect your own mailbox or Slack workspace.",
        ],
      },
      {
        heading: "Transfers outside the European Union",
        paragraphs: [
          "Some of these providers are based in the United States. Transfers take place with the safeguards the GDPR provides: adequacy decisions of the European Commission or standard contractual clauses.",
        ],
      },
      {
        heading: "How long we keep them",
        paragraphs: [
          `Data stay for as long as the workspace is active. When it is closed they are deleted within ${c.days} days, except those the law requires to be kept longer (for example invoices issued).`,
          "Connections to mail and Slack can be removed at any time from the settings, and the access keys with them.",
        ],
      },
      {
        heading: "How we protect them",
        paragraphs: [
          "Access keys to mail and Slack are encrypted with AES-256. Of API keys only the fingerprint is kept. Files open only from inside the application, after a permission check, and each person sees only what their role allows.",
        ],
      },
      {
        heading: "Cookies",
        paragraphs: [
          "The site uses only technical cookies: to keep you signed in and to remember the language and theme you chose. It uses no profiling or advertising cookies, and visit statistics are collected without cookies. That is why there is no consent banner.",
        ],
      },
      {
        heading: "Your rights",
        paragraphs: [
          `At any time you can ask to access your data, correct them, delete them, restrict their processing, receive them in a format another system can read, or object to the processing, by writing to ${c.privacyEmail}. We answer within one month.`,
          "If you believe the processing breaks the law you can lodge a complaint with the Italian data protection authority (garanteprivacy.it) or with the authority of your own country.",
        ],
      },
      {
        heading: "Changes to this notice",
        paragraphs: ["If this notice changes in substance we tell account holders by email before the change takes effect."],
      },
    ],
  };
}

export function termsOfService(locale: LegalLocale, company: Company): LegalDoc {
  const c = details(company, locale);
  if (locale === "it") {
    return {
      title: "Termini di servizio",
      intro: `Queste condizioni regolano l'uso di SpendPilot, un servizio di ${c.name} rivolto ad aziende e professionisti. Creando uno spazio di lavoro le si accetta.`,
      sections: [
        {
          heading: "Il servizio",
          paragraphs: [
            "SpendPilot è un registro delle spese aziendali: abbonamenti, fornitori, contratti, documenti e budget, con avvisi sulle scadenze.",
            "Non è un programma di contabilità e non dà consulenza fiscale o legale. Non si collega al conto bancario e non emette fatture elettroniche.",
          ],
        },
        {
          heading: "Account e spazio di lavoro",
          paragraphs: [
            "Chi crea lo spazio di lavoro ne è il titolare e decide chi invitare e con quale ruolo. Ognuno è responsabile di custodire le proprie credenziali e di ciò che viene fatto con il proprio account.",
            "Il servizio è riservato a chi agisce per la propria attività professionale o d'impresa.",
          ],
        },
        {
          heading: "Piani e pagamenti",
          paragraphs: [
            "I piani e i prezzi, in euro, sono quelli pubblicati nella pagina Prezzi al momento dell'acquisto. Le imposte applicabili sono indicate prima del pagamento.",
            "Il canone si paga in anticipo, ogni mese oppure ogni anno, e si rinnova da solo alla scadenza. Non è prevista una prova gratuita. Il piano Ultra è regolato da un contratto separato.",
            "Se un pagamento non va a buon fine il servizio resta attivo mentre viene ritentato; se il mancato pagamento persiste le funzioni a pagamento vengono sospese.",
          ],
        },
        {
          heading: "Disdetta",
          paragraphs: [
            "Si può disdire in ogni momento dalla pagina Pagamenti. Il piano resta attivo fino alla fine del periodo già pagato e non si rinnova. Salvo diverso obbligo di legge, il periodo già pagato non viene rimborsato.",
          ],
        },
        {
          heading: "Uso consentito",
          paragraphs: ["Non è consentito:"],
          list: [
            "usare il servizio per attività illecite o per inserire dati che non si ha il diritto di trattare;",
            "tentare di accedere a spazi di lavoro altrui o di aggirare le misure di sicurezza;",
            "rivendere il servizio o usarlo per costruirne uno concorrente;",
            "sovraccaricarlo con richieste automatiche oltre i limiti dell'accesso API.",
          ],
        },
        {
          heading: "I tuoi dati",
          paragraphs: [
            "I dati inseriti nello spazio di lavoro restano del cliente. SpendPilot li usa solo per fornire il servizio, come descritto nell'Informativa sulla privacy.",
            `Alla chiusura dello spazio di lavoro i dati vengono cancellati entro ${c.days} giorni.`,
          ],
        },
        {
          heading: "Esattezza delle cifre",
          paragraphs: [
            "Totali, previsioni e avvisi sono calcolati dai dati presenti nello spazio di lavoro: sono corretti quanto lo sono quei dati. La lettura automatica di ricevute e documenti può sbagliare, per questo ogni dato letto va confermato.",
            "Gli avvisi di rinnovo sono un aiuto: la responsabilità di disdire o rinnovare un contratto resta del cliente.",
          ],
        },
        {
          heading: "Disponibilità",
          paragraphs: [
            "Facciamo il possibile perché il servizio sia sempre raggiungibile, ma non garantiamo che lo sia senza interruzioni. Manutenzioni e guasti dei fornitori su cui poggia possono renderlo temporaneamente indisponibile.",
          ],
        },
        {
          heading: "Responsabilità",
          paragraphs: [
            "Salvo i casi di dolo o colpa grave e quelli in cui la legge non consente limitazioni, la responsabilità complessiva verso il cliente non supera quanto il cliente ha pagato per il servizio nei dodici mesi precedenti il fatto, e non comprende i danni indiretti, come il mancato guadagno.",
          ],
        },
        {
          heading: "Modifiche",
          paragraphs: [
            "Il servizio evolve: possiamo aggiungere, cambiare o togliere funzioni. Se cambiano i prezzi o queste condizioni in modo sostanziale lo comunichiamo per email con almeno trenta giorni di anticipo; chi non è d'accordo può disdire prima che la modifica abbia effetto.",
          ],
        },
        {
          heading: "Legge applicabile e foro",
          paragraphs: [`Queste condizioni sono regolate dalla legge italiana. Per ogni controversia è competente in via esclusiva il foro di ${c.court}.`],
        },
        {
          heading: "Contatti",
          paragraphs: [`${c.name}, ${c.address}, partita IVA ${c.vat}. Per scriverci: ${c.email}.`],
        },
      ],
    };
  }
  return {
    title: "Terms of service",
    intro: `These terms govern the use of SpendPilot, a service of ${c.name} for companies and professionals. By creating a workspace you accept them.`,
    sections: [
      {
        heading: "The service",
        paragraphs: [
          "SpendPilot is a register of company spending: subscriptions, suppliers, contracts, documents and budgets, with alerts on what is due.",
          "It is not accounting software and gives no tax or legal advice. It does not connect to a bank account and does not issue e-invoices.",
        ],
      },
      {
        heading: "Account and workspace",
        paragraphs: [
          "Whoever creates the workspace is its owner and decides whom to invite and with which role. Everyone is responsible for keeping their credentials safe and for what is done with their account.",
          "The service is reserved for those acting for their own business or profession.",
        ],
      },
      {
        heading: "Plans and payments",
        paragraphs: [
          "Plans and prices, in euro, are those published on the Pricing page at the time of purchase. Applicable taxes are shown before payment.",
          "The fee is paid in advance, monthly or yearly, and renews by itself when it falls due. There is no free trial. The Ultra plan is governed by a separate contract.",
          "If a payment fails the service stays on while it is retried; if the failure persists the paid features are suspended.",
        ],
      },
      {
        heading: "Cancelling",
        paragraphs: [
          "You can cancel at any time from the Billing page. The plan stays active until the end of the period already paid for and does not renew. Unless the law requires otherwise, the period already paid for is not refunded.",
        ],
      },
      {
        heading: "Acceptable use",
        paragraphs: ["You may not:"],
        list: [
          "use the service for unlawful activities or to enter data you have no right to process;",
          "try to reach other people's workspaces or to get round the security measures;",
          "resell the service or use it to build a competing one;",
          "overload it with automated requests beyond the limits of the API access.",
        ],
      },
      {
        heading: "Your data",
        paragraphs: [
          "The data entered in the workspace remain the customer's. SpendPilot uses them only to provide the service, as described in the Privacy notice.",
          `When the workspace is closed the data are deleted within ${c.days} days.`,
        ],
      },
      {
        heading: "Accuracy of the figures",
        paragraphs: [
          "Totals, forecasts and alerts are worked out from the data in the workspace: they are as correct as those data are. Automatic reading of receipts and documents can make mistakes, which is why every figure read must be confirmed.",
          "Renewal alerts are a help: the responsibility for cancelling or renewing a contract stays with the customer.",
        ],
      },
      {
        heading: "Availability",
        paragraphs: [
          "We do what we can to keep the service reachable at all times, but we do not guarantee it will be so without interruption. Maintenance and failures of the providers it relies on can make it temporarily unavailable.",
        ],
      },
      {
        heading: "Liability",
        paragraphs: [
          "Except in cases of wilful misconduct or gross negligence and where the law allows no limitation, total liability towards the customer does not exceed what the customer paid for the service in the twelve months before the event, and does not include indirect damages such as loss of profit.",
        ],
      },
      {
        heading: "Changes",
        paragraphs: [
          "The service evolves: we may add, change or remove features. If prices or these terms change in substance we give at least thirty days' notice by email; anyone who disagrees can cancel before the change takes effect.",
        ],
      },
      {
        heading: "Governing law and court",
        paragraphs: [`These terms are governed by Italian law. The court of ${c.court} has exclusive jurisdiction over any dispute.`],
      },
      {
        heading: "Contact",
        paragraphs: [`${c.name}, ${c.address}, VAT number ${c.vat}. To write to us: ${c.email}.`],
      },
    ],
  };
}
