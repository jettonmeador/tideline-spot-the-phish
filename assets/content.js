/* Spot the phish · course content
   Every address uses reserved domains (.example and .test) so nothing here
   points at a real organization. Harborview Credit Union is fictional.
   Its real domain in this story is harborviewcu.example. */
(function () {
  "use strict";

  const ORG_DOMAIN = "harborviewcu.example";

  const parts = [
    { id: "story", n: 1, title: "Why phishing works", short: "The story", minutes: 2 },
    { id: "tells", n: 2, title: "The five tells", short: "Five tells", minutes: 2 },
    { id: "inbox", n: 3, title: "Practice inbox", short: "Practice", minutes: 4 },
    { id: "check", n: 4, title: "Knowledge check", short: "Check", minutes: 2 },
  ];

  const goals = [
    "Explain why phishing fools smart, careful people",
    "Spot the five tells in any email, on a laptop or a phone",
    "Check where a link really goes before you click",
    "Report a suspicious email, and know what to do if you already clicked",
  ];

  /* The printable card on the finished screen */
  const card = {
    title: "When you spot a phish",
    steps: [
      { name: "Stop", text: "Don't click links, open attachments, or reply." },
      { name: "Check", text: "Look for the five tells: the sender's address, pressure to act now, a link that doesn't match, an attachment you didn't expect, and a request for login or payment." },
      { name: "Report", text: "Select Report phishing in your mail app. Not sure? Report it anyway." },
    ],
    clicked: "Already clicked or typed your password? Report it right away and change your password. Call the IT Service Desk at extension 4400. You won't be in trouble for reporting.",
  };

  /* ---- Part 1: the story --------------------------------------------- */
  const story = [
    {
      art: "monday",
      overline: "Monday, 9:12 a.m.",
      title: "A normal, busy morning",
      body: [
        "Dana works in member services at Harborview Credit Union. The phones are ringing, two members are already waiting, and there are forty new emails in her inbox.",
        "She's good at her job. She's also in a hurry.",
      ],
      alt: "Dana stands at the branch counter behind a laptop while a phone rings beside her. Two members wait in line. A wall clock shows just after nine, and the sea is visible through the window.",
    },
    {
      art: "email",
      overline: "9:14 a.m.",
      title: "One email asks for a quick favor",
      body: [
        "The subject says “Action required: your mailbox will be locked at 11:00.” It's signed IT Service Desk and has the Harborview logo.",
        "It asks her to sign in and confirm her account. It looks like a hundred other emails she's seen.",
      ],
      alt: "An open laptop shows an email with a logo band, a few lines of text and a large sign-in button. An alarm clock sits next to it.",
    },
    {
      art: "hook",
      overline: "Why it almost works",
      title: "Phishing aims at feelings, not knowledge",
      body: [
        "The email borrows trust (it looks like IT), adds pressure (a deadline), and arrives when Dana is busy.",
        "Attackers send thousands of these at once. They only need one person to take the bait.",
      ],
      key: "Getting fooled isn't about being careless. Smart, careful people get caught when they're rushed.",
      alt: "A small boat on a calm sea lowers a fishing line. On the hook is an envelope instead of bait, and a few fish swim nearby.",
    },
    {
      art: "pause",
      overline: "Five seconds",
      title: "Dana pauses before she clicks",
      body: [
        "She rests her mouse on the link without clicking. The real address pops up, and it isn't Harborview's: it's harborviewcu-mail.test.",
        "She checks the sender too. Same problem: the address ends in harborviewcu-helpdesk.test.",
      ],
      alt: "A mouse pointer rests on a link in an email. A small box below the link shows the link's real address. Dana stands to one side, thinking.",
    },
    {
      art: "lighthouse",
      overline: "9:15 a.m.",
      title: "One report protects everyone",
      body: [
        "Instead of signing in, Dana selects Report phishing. Within minutes the security team removes the email from every inbox. Twelve coworkers had received it.",
        "In this module you'll learn the five tells Dana spotted, practice on an inbox, and finish with a short check.",
      ],
      alt: "A lighthouse on a headland shines its beam across the water. Small boats in the beam turn safely away from the rocks.",
    },
  ];

  /* ---- Part 2: the five tells ---------------------------------------- */
  const tells = [
    {
      id: "sender",
      icon: "at",
      name: "The sender's address",
      lead: "Anyone can call themselves “IT Service Desk.” The address is what counts. At Harborview, internal mail always comes from @" + ORG_DOMAIN + ".",
      example: "sender",
      check: "Read the part after the @, right to the end. Watch for extra words, swapped letters, or the real name with something added after it.",
      phone: "On a phone, tap the sender's name to see the full address.",
    },
    {
      id: "urgency",
      icon: "clock",
      name: "Pressure to act now",
      lead: "Deadlines in hours, threats to lock your account or delay your pay, and requests to keep it secret. Pressure is designed to skip your thinking.",
      example: "urgency",
      check: "Slow down. A real deadline will survive a five-minute check. A normal date (“enrollment closes Friday”) isn't the same as a threat.",
    },
    {
      id: "link",
      icon: "link",
      name: "A link that doesn't match",
      lead: "The words you see aren't always where a link goes. The text can show a Harborview address while the link leads somewhere else.",
      example: "link",
      check: "Before you click, rest your mouse on the link, or press and hold it on a phone. Read the real address that appears.",
      phone: "Try it now: rest your pointer on the link above, or move to it with the Tab key.",
      phoneTouch: "Try it now: press and hold the link above.",
    },
    {
      id: "attachment",
      icon: "paperclip",
      name: "An attachment you didn't expect",
      lead: "Files you weren't expecting, especially .zip, .html, or .exe files, or documents that ask you to “enable content.” A real coworker's account can be hacked too.",
      example: "attachment",
      check: "If you weren't expecting it, check with the sender using a phone number or chat you already know. Don't reply to the email to ask.",
    },
    {
      id: "request",
      icon: "key",
      name: "A request for login or payment",
      lead: "Any email that asks you to sign in, confirm a password, change bank details, send money, or buy gift cards.",
      example: "request",
      check: "Harborview will never ask for your password by email. Go to the site or app the way you normally do, never through the email's link.",
    },
  ];

  const tellIds = tells.map((t) => t.id);

  /* ---- Part 3: the practice inbox ------------------------------------ */
  const me = "you@" + ORG_DOMAIN;
  const emails = [
    {
      id: "e1",
      fromName: "IT Service Desk",
      fromAddr: "it-support@harborviewcu-helpdesk.test",
      time: "9:14 AM",
      date: "Today, 9:14 AM",
      subject: "Action required: mailbox storage full",
      preview: "Your Harborview mailbox has reached 99% of its storage limit. Verify your account within 2 hours…",
      body: [
        { p: "Hello," },
        { p: "Your Harborview mailbox has reached 99% of its storage limit. To avoid losing incoming mail, verify your account within 2 hours." },
        { p: "After 11:00 AM your mailbox will be locked." },
        { link: "https://mail.harborviewcu.example/verify", href: "http://harborviewcu-mail.test/verify?user=you" },
        { p: "Thank you,\nIT Service Desk" },
      ],
      phish: true,
      tells: {
        sender: "The address ends in harborviewcu-helpdesk.test, not " + ORG_DOMAIN + ".",
        urgency: "“Within 2 hours” and a threat to lock your mailbox.",
        link: "The link text shows a Harborview address, but it really goes to harborviewcu-mail.test.",
        request: "It asks you to sign in to “verify” your account.",
      },
      summary: "This is the email from Dana's story. Four tells in one message.",
    },
    {
      id: "e2",
      fromName: "Jordan Okafor",
      fromAddr: "j.okafor@" + ORG_DOMAIN,
      time: "8:52 AM",
      date: "Today, 8:52 AM",
      subject: "December shift rota",
      preview: "Hi team, as promised in Friday's huddle, here's the December rota…",
      body: [
        { p: "Hi team," },
        { p: "As promised in Friday's huddle, here's the December rota. Swaps still go through me by the 5th." },
        { attachment: "December-rota.xlsx", size: "18 KB", kind: "Spreadsheet" },
        { p: "Thanks,\nJordan\nBranch manager, Bayside" },
      ],
      phish: false,
      clear: {
        sender: "Jordan's real " + ORG_DOMAIN + " address.",
        attachment: "An ordinary spreadsheet you were told was coming.",
      },
      summary: "Attachments aren't bad on their own. This one was expected, from a real address, and asks nothing risky.",
    },
    {
      id: "e3",
      fromName: "Elena Ruiz",
      fromAddr: "elena.ruiz.ceo@quickmail.test",
      time: "8:31 AM",
      date: "Today, 8:31 AM",
      subject: "Quick favor. Are you at your desk?",
      preview: "I'm in back-to-back meetings and need your help with something confidential…",
      body: [
        { p: "I'm in back-to-back meetings and need your help with something confidential." },
        { p: "Please buy five $100 gift cards for a member appreciation event and send me photos of the codes in the next 30 minutes. I'll pay you back today." },
        { p: "Don't mention this to anyone yet. It's a surprise." },
        { p: "Elena\nSent from my phone" },
      ],
      phish: true,
      tells: {
        sender: "A personal address at quickmail.test, not the CEO's " + ORG_DOMAIN + " address.",
        urgency: "“In the next 30 minutes,” and a request to keep it secret.",
        request: "Payment in gift card codes. No real leader asks for this by email.",
      },
      summary: "Pretending to be a senior leader is a common trick. Check with their office using a contact you already know.",
    },
    {
      id: "e4",
      fromName: "IT Service Desk",
      fromAddr: "servicedesk@" + ORG_DOMAIN,
      time: "Yesterday",
      date: "Yesterday, 4:05 PM",
      subject: "Planned maintenance: Saturday 6:00 to 8:00 AM",
      preview: "On Saturday, email and the intranet will be unavailable from 6:00 to 8:00 AM…",
      body: [
        { p: "Hello," },
        { p: "On Saturday, November 22, email and the intranet will be unavailable from 6:00 to 8:00 AM while we install updates. You don't need to do anything." },
        { p: "We'll post status updates here:" },
        { link: "intranet.harborviewcu.example/it-status", href: "https://intranet.harborviewcu.example/it-status" },
        { p: "Questions? Call the IT Service Desk at extension 4400.\nIT Service Desk" },
      ],
      phish: false,
      clear: {
        sender: "Same display name as the first email, but this is the real " + ORG_DOMAIN + " address.",
        link: "The link goes exactly where it says.",
        request: "It asks nothing of you.",
      },
      summary: "Compare it with the first email: same name, different address, no pressure.",
    },
    {
      id: "e5",
      fromName: "SignPoint Documents",
      fromAddr: "no-reply@signpoint-docs.test",
      time: "Yesterday",
      date: "Yesterday, 11:47 AM",
      subject: "You have 1 document waiting for your signature",
      preview: "Loan_Agreement_FINAL has been shared with you for signature…",
      body: [
        { p: "Loan_Agreement_FINAL has been shared with you for signature." },
        { p: "Open the attached file or select Review document, then sign in with your work email to view it." },
        { button: "Review document", href: "http://signpoint-docs.test.account-verify.test/open" },
        { attachment: "Loan_Agreement_FINAL.html", size: "4 KB", kind: "Web page file" },
      ],
      phish: true,
      tells: {
        sender: "An outside signing service Harborview doesn't use.",
        link: "The Review document button goes to account-verify.test.",
        attachment: "An unexpected .html file. These often open a fake sign-in page.",
        request: "It asks you to sign in with your work email.",
      },
      summary: "No pressure this time, but four other tells. You don't need every tell to report.",
    },
    {
      id: "e6",
      fromName: "Payroll Team",
      fromAddr: "payroll@harborviewcu.example.payroll-update.test",
      time: "Mon",
      date: "Monday, 2:18 PM",
      subject: "Confirm your direct deposit before Friday's payroll",
      preview: "We're moving to a new payroll system. To make sure you're paid on Friday…",
      body: [
        { p: "We're moving to a new payroll system. To make sure you're paid on Friday, confirm your bank account details by the end of today." },
        { p: "Accounts not confirmed will be paid by paper check, which can take up to 3 weeks." },
        { button: "Confirm my details", href: "https://harborviewcu.example.payroll-update.test/bank" },
        { p: "Payroll Team" },
      ],
      phish: true,
      tells: {
        sender: "It starts with harborviewcu.example, but the real domain is at the end: payroll-update.test.",
        urgency: "“By the end of today,” and a threat to delay your pay.",
        link: "The button leads to payroll-update.test, not Harborview.",
        request: "It asks for your bank details.",
      },
      summary: "A tricky one. Always read an address all the way to the end.",
    },
    {
      id: "e7",
      fromName: "People & Culture",
      fromAddr: "benefits@" + ORG_DOMAIN,
      time: "Mon",
      date: "Monday, 9:02 AM",
      subject: "Reminder: benefits enrollment closes November 28",
      preview: "Open enrollment for next year's benefits closes Friday, November 28…",
      body: [
        { p: "Hello," },
        { p: "This is a reminder that open enrollment for next year's benefits closes Friday, November 28. If you don't make changes, your current plans continue." },
        { p: "To review your options, open the intranet and choose Benefits, or use this link:" },
        { link: "intranet.harborviewcu.example/benefits", href: "https://intranet.harborviewcu.example/benefits" },
        { p: "We will never ask for your password by email.\nPeople & Culture" },
      ],
      phish: false,
      clear: {
        sender: "The real " + ORG_DOMAIN + " address.",
        urgency: "A normal deadline, with no threat. Nothing bad happens if you wait.",
        link: "The link goes exactly where it says.",
      },
      summary: "A deadline alone isn't a tell. Look for pressure, threats, and the other tells.",
    },
    {
      id: "e8",
      fromName: "Coastline Office Supply",
      fromAddr: "accounts@coastline-supp1y.test",
      time: "Mon",
      date: "Monday, 8:40 AM",
      subject: "URGENT: updated bank details for invoice #4471",
      preview: "Our bank has changed. Please use the new details in the attached file…",
      body: [
        { p: "Hello," },
        { p: "Our bank has changed. Please use the new details in the attached file for invoice #4471 and all future payments." },
        { p: "This payment is overdue. Please process it today to avoid a late fee and a hold on your account." },
        { attachment: "Invoice_4471.zip", size: "212 KB", kind: "Compressed folder" },
        { p: "Accounts Team\nCoastline Office Supply" },
      ],
      phish: true,
      tells: {
        sender: "“supp1y” uses the number 1 instead of the letter l. Coastline's real address ends in coastline-supply.example.",
        urgency: "“URGENT,” “overdue,” and a late fee threat.",
        attachment: "A .zip file you didn't expect.",
        request: "It asks you to send payments to new bank details.",
      },
      summary: "Changed bank details are a classic. Always confirm by calling the supplier on a number you already have.",
    },
  ];

  /* ---- Part 4: the check ---------------------------------------------- */
  const questions = [
    {
      id: "q1",
      q: "An email signed “Harborview IT” comes from it-help@harborviewcu-support.test. What does the address tell you?",
      options: [
        "It's from Harborview, because the name says IT.",
        "It isn't from Harborview. Internal mail comes from @" + ORG_DOMAIN + ".",
        "It's safe if it has the Harborview logo.",
        "Nothing. You can't check an email address.",
      ],
      answer: 1,
      why: "The part after the @ is harborviewcu-support.test. Logos and display names are easy to fake; the address is the tell.",
    },
    {
      id: "q2",
      q: "A link says intranet.harborviewcu.example/pay. When you rest your mouse on it, the real address is http://harborview-pay.test/login. What should you do?",
      options: [
        "Click it, because the text shows the intranet.",
        "Copy the link into a new browser window.",
        "Don't click. Report the email.",
        "Reply and ask the sender if it's real.",
      ],
      answer: 2,
      why: "The real address doesn't match the text, so the link is the tell. Copying it or replying still puts you in contact with the attacker.",
    },
    {
      id: "q3",
      q: "Which line is the clearest sign of pressure to act now?",
      options: [
        "“The team meeting is on Thursday at 2:00.”",
        "“Benefits enrollment closes on November 28.”",
        "“Let me know when you have a moment.”",
        "“Verify in the next 30 minutes or your account will be closed.”",
      ],
      answer: 3,
      why: "A short deadline paired with a threat is pressure. Normal dates and deadlines without a threat are not a tell on their own.",
    },
    {
      id: "q4",
      q: "A coworker you know sends “Scan_0412.zip” with no message. You weren't expecting it. What's the best next step?",
      options: [
        "Check with them by phone or a chat you already use, and report it if they didn't send it.",
        "Open it. You know them.",
        "Reply to the email and ask if they sent it.",
        "Forward it to your team to see if anyone else got it.",
      ],
      answer: 0,
      why: "Their account may be hacked, so a reply could go straight to the attacker. Check another way you already trust.",
    },
    {
      id: "q5",
      q: "Your CEO emails from a personal address and asks you to quietly buy gift cards for an event. What should you do?",
      options: [
        "Buy them. Leaders are busy.",
        "Report it, and check with the CEO's office using a contact you already know.",
        "Reply and ask for a receipt first.",
        "Buy one card, just to be safe.",
      ],
      answer: 1,
      why: "Gift cards, secrecy, and a personal address are three tells at once. Report it and check another way.",
    },
    {
      id: "q6",
      q: "You clicked a link and typed your password, then realized the page was fake. What now?",
      options: [
        "Say nothing and hope it's fine.",
        "Wait to see if anything strange happens.",
        "Delete the email so no one else sees it.",
        "Report it right away and change your password.",
      ],
      answer: 3,
      why: "Speed matters more than anything. Reporting quickly lets the security team lock things down. You won't be in trouble for reporting.",
    },
  ];

  window.STP = window.STP || {};
  Object.assign(window.STP, { ORG_DOMAIN, me, parts, goals, card, story, tells, tellIds, emails, questions });
})();
