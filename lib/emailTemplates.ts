import { EmailTemplate } from "./types";

/**
 * Seeded into every new studio's `email_templates` table the first time they're
 * needed (Emails page, Settings, or the Dashboard's Reminders panel, whichever
 * loads first). Kept in one place so everything agrees on template names, since
 * the Reminders panel looks templates up by name (e.g. "Balance due reminder").
 *
 * Merge fields available: {{bride_name}}, {{wedding_date}}, {{venue}},
 * {{contract_total}}, {{deposit_amount}}, {{balance_due}}, {{studio_name}},
 * {{contact_email}}, {{contact_phone}}, {{trial_pick_link}}, {{questionnaire_link}}, {{feedback_link}}.
 */
export const DEFAULT_TEMPLATES: Omit<EmailTemplate, "id" | "studio_id" | "created_at">[] = [
  {
    name: "Inquiry response",
    subject: "Your wedding hair & makeup inquiry, {{wedding_date}}",
    body: `Hi {{bride_name}},

Thank you so much for reaching out about your wedding on {{wedding_date}} at {{venue}}. Congratulations! I'd love to be part of your day.

Here is how booking works with {{studio_name}}:

1. Quote and contract: I'll send you a personalized quote and contract that covers your services, your wedding party, and the schedule. You can review it and accept online.
2. Deposit: A deposit of {{deposit_amount}} reserves your date. Dates are held only once the contract is signed and the deposit is paid.
3. Preview: Your preview session lets us perfect your look well before the wedding.
4. Wedding day: I'll build a timeline with you so everyone is ready on time and stress-free.

To put together your quote, it helps to know:
- How many people need hair, makeup, or both (including you)
- Where you'll be getting ready, and what time you'd like to be photo-ready
- Any inspiration photos you love

Reply here with those details and I'll send your quote over.

Warmly,
{{studio_name}}`,
  },
  {
    name: "Quote follow-up",
    subject: "Following up on your quote for {{wedding_date}}",
    body: `Hi {{bride_name}},

I wanted to follow up on the quote I sent for your wedding on {{wedding_date}} at {{venue}}. I know planning has a lot of moving parts!

Your date is not held until the contract is signed and the deposit of {{deposit_amount}} is received, so I wanted you to know I'm happy to answer any questions or adjust your services if something doesn't feel right.

If you've decided to go another direction, no hard feelings at all. A quick note lets me release the date for another couple.

Warmly,
{{studio_name}}`,
  },
  {
    name: "Booking confirmation",
    subject: "You're booked! {{wedding_date}} at {{venue}}",
    body: `Hi {{bride_name}},

You're officially on the calendar for {{wedding_date}} at {{venue}}! I'm so excited for your day.

Your booking at a glance:
- Contract total: {{contract_total}}
- Deposit: {{deposit_amount}}
- Remaining balance: {{balance_due}}, due 7 days before your wedding unless your contract says otherwise

What happens next:
- Preview: I'll send you times to choose from so we can finalize your look.
- Final details: About 4 to 6 weeks before the wedding I'll ask for your final head count, getting-ready address, and timeline.
- Wedding week: I'll send a day-of guide with arrival time, prep tips, and what to have ready.

If anything about your plans changes, please tell me in writing as soon as you can so I can keep your schedule accurate.

Warmly,
{{studio_name}}`,
  },
  {
    name: "Deposit received",
    subject: "Deposit received, thank you!",
    body: `Hi {{bride_name}},

Thank you! I've received your deposit and your date, {{wedding_date}}, is now officially reserved for you.

Your remaining balance of {{balance_due}} is due before the wedding as outlined in your contract. I'll send a reminder ahead of time too.

Please keep this email for your records. If you have any questions about your contract or invoice, just reply here.

Warmly,
{{studio_name}}`,
  },
  {
    name: "Preview time options",
    subject: "Pick your preview time",
    body: `Hi {{bride_name}},

I have a few openings for your bridal preview. Pick whichever works best for you here:

{{trial_pick_link}}

Please plan to arrive with clean, dry hair and a bare, moisturized face unless we've agreed otherwise. Bring photos of your dress neckline or a picture of the dress, any veil or hair accessories you plan to wear, and your inspiration images. The preview is the best time to try ideas, so don't hold back.

If none of the times work, reply and we'll find another.

See you soon!
{{studio_name}}`,
  },
  {
    name: "Quote declined follow-up",
    subject: "Thank you, {{bride_name}}",
    body: `Hi {{bride_name}},

Thank you so much for considering {{studio_name}} for your wedding. I completely understand that it wasn't the right fit.

If you're open to it, I would love to know what made the difference (price, timing, style, or something else). It helps me get better, and if it was the quote I'm happy to look at other options that might work for you, like adjusting services.

Either way, I'm wishing you the most beautiful wedding day!

{{studio_name}}`,
  },
  {
    name: "Declined: Found another stylist",
    subject: "Congratulations, {{bride_name}}!",
    body: `Hi {{bride_name}},

Thank you for letting me know, and congratulations on finding your artist! Choosing the right person for your wedding morning is a big decision, and I'm so glad you found someone you feel good about.

If you're ever open to sharing, I'd love to know what made the difference (their style, a package detail, or something else). It helps me improve for future brides, and there's no pressure to answer.

One small note: if your plans change or you'd like extra help on the day, such as a touch-up artist or a second stylist for your bridal party, I'd be happy to talk it through.

Wishing you a beautiful wedding!
{{studio_name}}`,
  },
  {
    name: "Declined: Pricing",
    subject: "Let's find something that works, {{bride_name}}",
    body: `Hi {{bride_name}},

Thank you for being honest about the quote. Budget matters, and I would rather find something that works for you than have you stretch.

Here are a few ways we could bring it closer to where you want to be:

- Adjust the services (for example, hair only or makeup only for your bridesmaids)
- Move the preview or rehearsal to a lighter option
- Choose a different start time that fits a shorter schedule
- Set up a payment plan for the balance so the total feels more manageable

If you tell me the range you have in mind, I'll look at what I can do and send you a revised quote, with no need to fill out anything again. Your date is not held until a deposit is received, so I'd like to hear back soon if you're interested.

Warmly,
{{studio_name}}`,
  },
  {
    name: "Declined: Services not a fit",
    subject: "Let me adjust your quote, {{bride_name}}",
    body: `Hi {{bride_name}},

Thank you for your feedback on the quote. I'd like to get this right for you.

Could you tell me what was missing or didn't feel right? For example:

- A different look or style than I described
- More or fewer people getting hair or makeup
- A service you hoped to see included (lashes, a trial, touch-ups, a getting-ready location)
- A different timeline for the morning

I can rebuild your quote around what you actually want and send it over, with no new form to fill out. Just reply with a few details and I'll take care of the rest.

Warmly,
{{studio_name}}`,
  },
  {
    name: "Declined: Date or plans changed",
    subject: "Whenever you're ready, {{bride_name}}",
    body: `Hi {{bride_name}},

Thank you for letting me know that your plans changed. I completely understand, and I'm sorry for the shuffle! Wedding planning rarely goes in a straight line.

If you land on a new date or venue, send me a quick note. I'll check my calendar right away and update your quote, so you won't need to start over.

Wishing you all the best with the planning.
{{studio_name}}`,
  },
  {
    name: "Declined: Needs more time",
    subject: "No rush, {{bride_name}}, but a quick heads up",
    body: `Hi {{bride_name}},

Thank you for the update. Take the time you need to decide, and feel free to ask me anything that would help.

One thing to know: your date is not held until the contract is signed and the deposit is received, so another couple could book it in the meantime. If you'd like, I can hold off for a few days while you decide. Just tell me what works.

If a question is what's holding you back (pricing, services, timing, or what a preview involves), reply here and I'll go through it with you.

Warmly,
{{studio_name}}`,
  },
  {
    name: "Inquiry declined: Date unavailable",
    subject: "Your wedding on {{wedding_date}}",
    body: `Hi {{bride_name}},

Thank you so much for thinking of {{studio_name}} for your wedding on {{wedding_date}}. Congratulations! I'm so sorry to say I'm not available for your date, and I would hate for you to wait on me.

I would love to help you find the right artist. If it helps, I'm happy to recommend a few trusted stylists, so just reply and let me know. And if your date ever changes, I would be glad to hear from you again.

Wishing you the most beautiful day!
{{studio_name}}`,
  },
  {
    name: "Inquiry declined: Outside service area",
    subject: "Your wedding at {{venue}}",
    body: `Hi {{bride_name}},

Thank you for reaching out about your wedding at {{venue}} on {{wedding_date}}. Congratulations!

Unfortunately, your venue is outside the area I'm able to serve, so I won't be able to take on your wedding. I'm sorry I can't be there. If you'd like, reply and I'll gladly point you to a few artists I trust who work near you.

Wishing you the most beautiful day!
{{studio_name}}`,
  },
  {
    name: "Inquiry declined: Not a fit",
    subject: "Thank you for your inquiry",
    body: `Hi {{bride_name}},

Thank you so much for considering {{studio_name}} for your wedding. Congratulations! After looking at the details, I don't think I'm the right fit for your day, and I want you to have an artist who is perfect for it.

I'm glad to recommend a few stylists I trust if you reply. Wishing you a wonderful wedding!
{{studio_name}}`,
  },
  {
    name: "Preview prep questionnaire",
    subject: "A few quick questions before your preview",
    body: `Hi {{bride_name}},

So excited for your preview! To help me prepare, could you answer a few quick questions beforehand? It takes about 5 minutes:

{{questionnaire_link}}

Please also bring a photo of your dress and any accessories if you can.

See you soon!
{{studio_name}}`,
  },
  {
    name: "Preview reminder",
    subject: "Your preview session is coming up",
    body: `Hi {{bride_name}},

Just a reminder about your upcoming preview session. I can't wait to see you!

A few quick things:
- Arrive with clean, dry hair and a moisturized face
- Bring your inspiration photos, dress photo, and any accessories
- Wear a top similar to your dress neckline if you can (a button-up or wide neckline works well)

If you need to change your appointment, please let me know as early as you can so I can offer your time to another bride.

See you soon!
{{studio_name}}`,
  },
  {
    name: "Preview feedback",
    subject: "How was your preview?",
    body: `Hi {{bride_name}},

Thank you so much for coming in for your preview! I'd love to hear how it went and what you want for your wedding day look. It takes about two minutes:

{{feedback_link}}

Your answers help me fine-tune everything so your wedding morning is exactly what you pictured. If you'd like to adjust anything, I'm happy to talk it through.

Thank you!
{{studio_name}}`,
  },
  {
    name: "Final details request",
    subject: "Final details for your wedding on {{wedding_date}}",
    body: `Hi {{bride_name}},

Your wedding on {{wedding_date}} is coming up quickly! To finalize your timeline, I need a few details from you.

Please reply with:
1. Your final head count for hair and makeup (names and services for each person)
2. The full address where we'll be getting ready, plus the room or suite, and parking or access instructions
3. The time you need to be photo-ready, and the time your photographer will arrive
4. The name and phone number of one person I can contact on the morning of the wedding
5. Any changes to your look or inspiration since the preview

Please send your final head count at least 30 days before the wedding. Additions after that depend on my availability and may include a rush fee.

Thank you!
{{studio_name}}`,
  },
  {
    name: "Balance due reminder",
    subject: "Balance due for your wedding day",
    body: `Hi {{bride_name}},

Just a friendly reminder that your remaining balance of {{balance_due}} is due before your wedding on {{wedding_date}}.

You can pay using the payment details on your invoice. Once it's received, I'll send you a confirmation for your records.

Please let me know if you have any questions, or if there is anything about your invoice you'd like to review together.

Thank you!
{{studio_name}}`,
  },
  {
    name: "Wedding week details",
    subject: "Your wedding week guide",
    body: `Hi {{bride_name}},

It's almost here! A few reminders to make your wedding morning smooth:

- Hair: Start with clean, completely dry hair, free of product. Please don't use conditioner or oils on the day-of, and skip heavy treatments in the days before.
- Skin: Moisturize the night before and keep your skin routine simple. Don't try new products this week.
- Getting ready space: Please have a spot with good natural light near a mirror and an outlet, plus a few chairs. A clear surface for my kit helps a lot.
- Clothing: Wear a button-up or zip-front top so we don't mess up your hair and makeup when you change.
- Fuel up: Eat breakfast and have water and snacks handy for everyone.
- Timeline: Your timeline in your bride portal has each person's start time. Please make sure everyone in your party is ready at their time.

Your remaining balance, if any, was due before today. If you haven't paid yet, please reach out so we can sort it out right away.

I'm so honored to be part of your day. See you soon!
{{studio_name}}`,
  },
  {
    name: "Thank-you / review request",
    subject: "Thank you, {{bride_name}}!",
    body: `Hi {{bride_name}},

It was such an honor being part of your wedding day! Congratulations again to you both.

If you have a moment, I would so appreciate a review. It means the world to a small business like mine, and it helps other couples find me. If your photographer shares photos, I'd love to see them too (and tag me, if you're comfortable with it).

Wishing you a lifetime of happiness!
{{studio_name}}`,
  },
];
