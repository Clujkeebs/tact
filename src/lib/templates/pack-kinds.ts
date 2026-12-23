/**
 * What a pack needs on the page kinds that do a job: a dashboard with its own
 * records in it, a checkout that can take the order, a product page whose
 * button buys the thing on it.
 *
 * Found through the template's seed, like the pack's labels and its product
 * screen, so a Studio project never shows another business's records. Every
 * name, date and amount in a dashboard is sample content and the page says so.
 */

export interface PackDashboard {
  /** The one thing this person opened the page to see. */
  now: { label: string; value: string; note: string; action: string };
  table: { title: string; head: string[]; rows: string[][] };
  side: { title: string; rows: [label: string, value: string][] };
  /** A day or week of readings, where the business has them. Percentages of the highest. */
  bars?: { title: string; unit: string; rows: [label: string, value: number][] };
}

const dash = (
  now: [label: string, value: string, note: string, action: string],
  table: [title: string, head: string[], rows: string[][]],
  side: [title: string, rows: [string, string][]],
  bars?: [title: string, unit: string, rows: [string, number][]],
): PackDashboard => ({
  now: { label: now[0], value: now[1], note: now[2], action: now[3] },
  table: { title: table[0], head: table[1], rows: table[2] },
  side: { title: side[0], rows: side[1] },
  ...(bars ? { bars: { title: bars[0], unit: bars[1], rows: bars[2] } } : {}),
});

const DASHBOARDS: Record<string, PackDashboard> = {
  devtools: dash(
    ["Waiting on you", "2 previews to review", "Oldest has been open since Tuesday morning.", "Open the oldest"],
    ["Open pull requests", ["Branch", "Last push", "Preview"], [["saved-addresses", "12 minutes ago", "Live"], ["invoice-export", "1 hour ago", "Live"], ["upgrade-node", "Today, 09:40", "Build failed"], ["new-empty-states", "Yesterday", "Asleep"], ["search-filters", "Tuesday", "Live"]]],
    ["This workspace", [["Repositories", "4"], ["Previews running", "3 of 25"], ["Next clean-up", "Tonight"]]],
  ),
  "ai-assistant": dash(
    ["Pick up where you left off", "Cycling to school: briefing", "Draft 2. One sentence still has no source.", "Open the draft"],
    ["Drafts", ["Draft", "Sources used", "State"], [["Cycling to school: briefing", "2 of 3", "1 claim to check"], ["Library opening hours", "4 of 4", "Ready to send"], ["Grant answer, section 3", "6 of 9", "In review"], ["Autumn newsletter", "1 of 1", "Outline"]]],
    ["Your library", [["Source files", "37"], ["Added this week", "3"], ["Still reading", "1 PDF"]]],
  ),
  budgeting: dash(
    ["Safe to spend today", "$42", "After rent, two bills and your Lisbon goal.", "Add something you spent"],
    ["Before payday", ["What", "Amount", "When"], [["Rent", "$1,150", "Set aside"], ["Electricity", "$64", "Friday"], ["Phone", "$28", "Set aside"], ["Lisbon in June", "$90", "Goal"], ["Pay", "+$2,480", "In 6 days"]]],
    ["Goals", [["Lisbon in June", "$540 of $900"], ["New bike", "$120 of $600"]]],
    ["Spent this week", "$", [["Mon", 18], ["Tue", 44], ["Wed", 9], ["Thu", 61], ["Fri", 27]]],
  ),
  accounting: dash(
    ["Before April can close", "3 things left", "Two receipts and one transfer to confirm.", "Review them"],
    ["Needs a look", ["Payee", "Amount", "What is missing"], [["Train to Leeds", "$48.20", "Receipt"], ["Print shop", "$132.00", "Receipt"], ["Transfer to savings", "$1,000.00", "Confirm account"], ["Card payout", "$1,860.50", "Matched"], ["Paper supplier", "$214.00", "Matched"]]],
    ["April so far", [["Money in", "$8,412.00"], ["Money out", "$5,307.40"], ["Transactions matched", "141 of 144"]]],
  ),
  clinic: dash(
    ["Next appointment", "Thursday 12 June, 09:20", "Dr Osei, room 2. Please have your vaccine card with you.", "Change the time"],
    ["Results and messages", ["What", "From", "State"], [["Blood test, May", "Lab", "All in range"], ["Reply about your inhaler", "Dr Osei", "New"], ["Repeat prescription", "Pharmacy", "Ready to collect"], ["Travel vaccines", "Nurse Lind", "Book a second dose"]]],
    ["Before you come", [["Forms", "Done"], ["Insurance", "On file"], ["Fasting needed", "No"]]],
  ),
  wellness: dash(
    ["Tonight", "Evening wind-down, 12 minutes", "You usually play this one on a Tuesday.", "Press play"],
    ["Saved for later", ["Session", "Length", "Good for"], [["Between meetings", "3 min", "A tight jaw"], ["One quiet task", "15 min", "Starting something"], ["Morning stretch", "10 min", "Stiff mornings"], ["Three good things", "4 min", "Before sleep"]]],
    ["Your settings", [["Reminder", "21:45"], ["Downloaded", "4 sessions"], ["Voice", "Marta"]]],
  ),
  fitness: dash(
    ["Your next class", "Tuesday 18:30, Strength", "Deadlift and pull, with Coach Reyes. Two places left.", "Move my booking"],
    ["Last time you lifted", ["Lift", "Sets", "Next time"], [["Back squat", "5 x 5 at 60 kg", "62.5 kg"], ["Deadlift", "3 x 5 at 80 kg", "85 kg"], ["Bench press", "5 x 5 at 40 kg", "Same again"], ["Row", "4 x 8 at 35 kg", "37.5 kg"]]],
    ["This month", [["Classes booked", "3"], ["Classes done", "5"], ["Membership", "Two a week"]]],
    ["Back squat, best set", "kg", [["Feb", 45], ["Mar", 50], ["Apr", 57.5], ["May", 60]]],
  ),
  coffee: dash(
    ["Next delivery", "Friday 13 June", "Guji, Ethiopia. Two bags, ground for filter.", "Swap the coffee"],
    ["Your deliveries", ["Coffee", "Roasted", "State"], [["Guji, Ethiopia", "11 June", "Being roasted"], ["Huila, Colombia", "28 May", "Delivered"], ["Santa Ana, El Salvador", "14 May", "Delivered"], ["House espresso", "30 April", "Delivered"]]],
    ["Your subscription", [["Plan", "Regular, 2 bags"], ["Every", "Two weeks"], ["Grind", "Filter"]]],
  ),
  restaurant: dash(
    ["Your table", "Friday 13 June, 19:45", "Four people, by the window. We hold it for 15 minutes.", "Change the booking"],
    ["What the kitchen knows", ["Guest", "Note", "State"], [["You", "Nothing to avoid", "Confirmed"], ["Guest 2", "No hazelnuts", "Kitchen told"], ["Guest 3", "Vegetarian", "Kitchen told"], ["Guest 4", "Not said yet", "Ask them"]]],
    ["Good to know", [["Deposit", "None"], ["Free to cancel until", "Thursday 19:45"], ["Fire menu", "Available"]]],
  ),
  fashion: dash(
    ["On its way", "The crewneck, size M", "With the courier. Due on Thursday 12 June.", "Track the parcel"],
    ["Orders and repairs", ["Piece", "Date", "State"], [["The crewneck", "9 June", "On its way"], ["The cardigan, cuff repair", "2 June", "On the mending table"], ["The beanie", "11 March", "Delivered"], ["The everyday tee", "11 March", "Returned, refunded"]]],
    ["Care", [["Crewneck", "Hand wash cold"], ["Return by", "11 August"], ["Repairs", "Free for life"]]],
  ),
  furniture: dash(
    ["Your dining table", "Joinery, week 3 of 6", "The top is glued up. Legs are cut next.", "See workshop photos"],
    ["Where it stands", ["Stage", "When", "State"], [["Boards chosen", "19 May", "Done"], ["Top glued and planed", "3 June", "Done"], ["Legs and joints", "9 June", "On the bench"], ["Oil and cure", "23 June", "Next"], ["Delivery and assembly", "7 July", "Booked"]]],
    ["Your order", [["Timber", "European oak"], ["Size", "220 x 95 cm"], ["Balance due", "On delivery"]]],
  ),
  "real-estate": dash(
    ["Waiting for your answer", "2 offers on 14 Quay Street", "Your agent, Nadia Bell, will call at 17:00 to talk them through.", "Read both offers"],
    ["Offers and viewings", ["Buyer", "Offer", "Position"], [["Buyer A", "$412,000", "Mortgage agreed, no chain"], ["Buyer B", "$418,000", "Selling first"], ["Viewing, Saturday 10:00", "Booked", "Second visit"], ["Viewing, Saturday 11:30", "Booked", "First visit"]]],
    ["Your sale", [["Listed", "21 May"], ["Asking price", "$420,000"], ["Fee", "$4,900, on closing"]]],
  ),
  travel: dash(
    ["Lisbon to Porto by rail", "Leaves Saturday 14 June", "Meet your guide, Ines, at Santa Apolonia station at 10:30.", "Open the trip guide"],
    ["Day by day", ["Day", "Where", "Stay"], [["1 and 2", "Lisbon, Alfama on foot", "Small hotel, Graca"], ["3 and 4", "Tomar by slow train", "Guesthouse"], ["5 and 6", "Coimbra and the river", "Old college rooms"], ["7 to 10", "Porto and the Douro", "Small hotel, Ribeira"]]],
    ["Before you leave", [["Balance", "Paid"], ["Passport", "Checked"], ["Packing list", "4 left to tick"]]],
  ),
  course: dash(
    ["This week's project", "Joins and grouping", "Week 3 of 8. Hand it in by Sunday night.", "Open the project"],
    ["Your projects", ["Project", "Handed in", "Feedback"], [["Spreadsheets, properly", "Week 1", "Read"], ["First queries", "Week 2", "New, from Tomas"], ["Joins and grouping", "Not yet", "Due Sunday"], ["Charts people read", "Opens Monday", "Not started"]]],
    ["Your cohort", [["Live review", "Wednesday 18:00"], ["Mentor", "Tomas Reid"], ["Students", "14"]]],
  ),
  nonprofit: dash(
    ["Your next shift", "Saturday 14 June, 09:00", "Driving the harbour route with Sam. Three hours, van supplied.", "Swap this shift"],
    ["This week's collections", ["From", "What", "State"], [["Mill Lane bakery", "Bread, 4 crates", "Collected"], ["Harbour grocer", "Vegetables, 7 crates", "Collected"], ["School kitchen", "Hot meals, 30", "Friday 15:00"], ["Market stalls", "Fruit", "Needs a driver"]]],
    ["Your giving", [["Monthly gift", "$25"], ["Next payment", "1 July"], ["Receipt", "Ready to download"]]],
  ),
  studio: dash(
    ["We need this from you", "Choose a logo route by Thursday", "Two routes, both shown on the app icon and the van.", "Compare the two"],
    ["Brand sprint", ["Piece", "Due", "State"], [["Positioning page", "2 June", "Approved"], ["Logo routes", "10 June", "Waiting for you"], ["Colour and type", "13 June", "In progress"], ["Guidelines", "18 June", "Not started"], ["Launch assets", "20 June", "Not started"]]],
    ["Next review", [["When", "Thursday 14:00"], ["With", "Lea and Marcus"], ["Bring", "One decision-maker"]]],
  ),
  photography: dash(
    ["Your gallery is ready", "Choose 15 of 84", "Star the ones you like. I edit them within three days.", "Open the gallery"],
    ["Your session", ["Step", "When", "State"], [["Planning call", "28 May", "Done"], ["Shoot, two locations", "6 June", "Done"], ["Choose favourites", "By 16 June", "6 of 15 starred"], ["Edited files", "19 June", "Next"]]],
    ["Your licence", [["Use", "Press and web"], ["Files", "Print and web sizes"], ["Credit", "Photographer's name"]]],
  ),
  legal: dash(
    ["Waiting for you", "Sign the shareholder consent", "The last document before the round can close.", "Read and sign"],
    ["Seed round, documents", ["Document", "With", "State"], [["Term sheet", "Investor", "Signed"], ["Subscription agreement", "Investor's lawyers", "Second draft"], ["Shareholder consent", "You", "Needs a signature"], ["Option pool resolution", "Carol Hale", "Being drafted"]]],
    ["Fees", [["Agreed", "$7,500 fixed"], ["Billed so far", "$3,750"], ["Your partner", "Carol Hale"]]],
  ),
  recruiting: dash(
    ["Feedback due today", "Ines M., workshop manager", "Two of three scorecards are in. Yours is the last.", "Fill in the scorecard"],
    ["Open roles", ["Role", "In progress", "Next step"], [["Workshop manager", "4 of 31", "Offer drafted"], ["Weekend supervisor", "6 of 18", "Interviews this week"], ["Apprentice joiner", "0 of 44", "First read"], ["Bookkeeper", "2 of 9", "Waiting on a reply"]]],
    ["This week", [["Interviews", "5"], ["Waiting for a reply", "3 people"], ["Longest wait", "4 days"]]],
  ),
  security: dash(
    ["Fix this first", "A storage bucket is open to the public", "invoices-archive, opened by a policy change yesterday.", "See the fix"],
    ["Open findings", ["Finding", "Where", "Risk"], [["Bucket open to the public", "invoices-archive", "High"], ["Admin without two-step sign-in", "2 accounts", "High"], ["Access key not rotated", "deploy-bot", "Medium"], ["Port 22 open to any address", "staging", "Medium"], ["Unused role with write access", "old-importer", "Low"]]],
    ["Since the last scan", [["New", "1"], ["Fixed", "3"], ["Next scan", "Tomorrow, 06:00"]]],
  ),
  logistics: dash(
    ["Needs a call", "Order 1052, address query", "The driver in Leeds cannot find the building.", "Call the customer"],
    ["Late or at risk", ["Order", "Last scan", "Status"], [["1048", "Held at depot, Lyon", "Late by 2 days"], ["1052", "Address query, Leeds", "Call customer"], ["1051", "Out for delivery, Porto", "Due today"], ["1057", "Collected, Ghent", "On time"], ["1060", "Label made, Turin", "Not collected"]]],
    ["Today", [["In transit", "214"], ["Out for delivery", "38"], ["Returns arriving", "6"]]],
  ),
  energy: dash(
    ["Installation day", "Thursday 12 June, from 08:00", "Two installers. Please keep the drive clear for the van.", "Change the date"],
    ["Where your installation stands", ["Stage", "When", "State"], [["Roof survey", "6 May", "Done"], ["Design signed", "14 May", "Done"], ["Permit", "2 June", "Granted"], ["Scaffolding", "11 June", "Booked"], ["Panels and inverter", "12 June", "Booked"], ["Grid connection", "After the inspection", "Waiting"]]],
    ["Your system", [["Panels", "16, black, low rails"], ["Size", "7 kW"], ["Inverter", "Garage wall"]]],
    ["What a June day should make", "kWh", [["6am", 0.4], ["9am", 2.6], ["Noon", 5.1], ["3pm", 4.2], ["6pm", 1.7], ["9pm", 0.1]]],
  ),
  podcast: dash(
    ["New for members", "Bonus: the violin maker's workshop", "24 minutes that did not fit in episode 109.", "Play the bonus"],
    ["Your feed", ["Episode", "Length", "State"], [["112. The kitchen at 5am", "41 min", "18 min left"], ["111. Designing a font", "38 min", "Played"], ["110. Building a bridge", "44 min", "Played"], ["109. The violin maker", "39 min", "Saved"]]],
    ["Membership", [["Plan", "Member, $5 a month"], ["Private feed", "Connected"], ["Renews", "1 July"]]],
  ),
  "saas-analytics": dash(
    ["Asked this morning", "Where do people leave sign-up?", "Most leave before they confirm the email: 44 of 100 get past it.", "Open the answer"],
    ["Saved questions", ["Question", "Asked by", "Answer"], [["Where do people leave sign-up?", "You", "Email step"], ["Do new users come back?", "Priya", "38% in week 2"], ["Which export is used most?", "Jon", "CSV"], ["Did the new menu help?", "You", "Too early to say"]]],
    ["Workspace", [["Events this month", "412,000"], ["Limit", "1 million"], ["Dashboards", "7"]]],
    ["Sign-up, of 100 who start", "", [["Opened", 100], ["Email", 71], ["Confirmed", 44], ["Project", 38]]],
  ),
};

export interface PackSale {
  /** The product page's button. */
  buy: string;
  /** A choice the buyer has to make first: a size, a grind. */
  option?: { label: string; values: string[]; chosen: number };
  /** The checkout's heading and its button, when "Checkout" and "Pay" are wrong. */
  checkout?: string;
  pay?: string;
  /** "goods" are delivered, "place" is work done at an address, "none" needs no address. "free" takes no card. */
  needs: "goods" | "place" | "none" | "free";
  /** The lines under the product in the order summary, then the total. */
  lines: [label: string, value: string][];
  total: string;
}

const sale = (buy: string, needs: PackSale["needs"], total: string, lines: PackSale["lines"], more: Partial<PackSale> = {}): PackSale => ({ buy, needs, total, lines, ...more });
const monthly = (buy: string, price: string, line: string) => sale(buy, "none", price, [["Billed", "Every month"], [line, "Any time"]], { pay: `Subscribe for ${price} a month` });

const SALES: Record<string, PackSale> = {
  devtools: monthly("Start the Team plan", "$29", "Change plan or cancel"),
  "ai-assistant": monthly("Start Pro", "$18", "Cancel"),
  budgeting: sale("Start the free month", "none", "$0", [["First 30 days", "Free"], ["After that", "$10 a month"]], { pay: "Start the free month" }),
  accounting: sale("Start the free trial", "none", "$0", [["First 14 days", "Free"], ["After that", "$49 a month"]], { pay: "Start the free trial" }),
  clinic: sale("Book a check-up", "none", "$145", [["Bloodwork", "Included"], ["Written plan", "Included"]], { checkout: "Confirm your check-up", option: { label: "When suits you", values: ["Mornings", "Afternoons", "Saturday"], chosen: 0 } }),
  wellness: sale("Get the year", "none", "$60", [["Billed", "Once a year"], ["Cancel", "In two taps"]]),
  fitness: sale("Buy ten classes", "none", "$150", [["Expiry", "None"], ["Share with a friend", "Yes"]]),
  coffee: sale("Add to basket", "goods", "$23.50", [["Huila, 250g", "$19"], ["Delivery", "$4.50"]], { option: { label: "Grind", values: ["Whole bean", "Filter", "Espresso", "Cafetiere"], chosen: 0 } }),
  restaurant: sale("Buy a voucher", "none", "$100", [["Valid for", "One year"], ["Sent by", "Email, today"]], { option: { label: "Amount", values: ["$50", "$100", "$150", "$200"], chosen: 1 } }),
  fashion: sale("Add to bag", "goods", "$146", [["Crewneck, size M", "$140"], ["Delivery", "$6"]], { option: { label: "Size", values: ["XS", "S", "M", "L", "XL"], chosen: 2 } }),
  furniture: sale("Order this table", "goods", "$1,950", [["Table, 220 x 95 cm", "$1,950"], ["Delivery and assembly", "Free"], ["Ready in", "About six weeks"]], { option: { label: "Length", values: ["180 cm", "200 cm", "220 cm", "240 cm"], chosen: 2 } }),
  "real-estate": sale("Book the valuation", "free", "Free", [["Visit", "Within 48 hours"], ["Obligation to sell", "None"]], { checkout: "Book your valuation", pay: "Book the valuation" }),
  travel: sale("Hold a place for $200", "none", "$200 today", [["Trip price, per person", "$2,400"], ["Balance, 60 days before", "$2,200"]], { checkout: "Hold your place", pay: "Pay the $200 deposit", option: { label: "Leaves", values: ["17 May", "14 June", "6 September"], chosen: 1 } }),
  course: sale("Apply for the cohort", "none", "$890", [["Starts", "Monday 1 September"], ["Full refund", "First two weeks"]], { checkout: "Take your place" }),
  nonprofit: sale("Give $25 a month", "none", "$25 a month", [["Tax-deductible", "Yes"], ["Change or cancel", "Any time"]], { checkout: "Your monthly gift", pay: "Give $25 a month", option: { label: "Each month", values: ["$10", "$25", "$50", "$100"], chosen: 1 } }),
  studio: sale("Book a sprint", "none", "$6,000 today", [["Brand sprint", "$12,000"], ["Second half", "On handover"]], { checkout: "Book your sprint", pay: "Pay the first half, $6,000" }),
  photography: sale("Book a session", "none", "$750", [["Edited photos", "15"], ["Reschedule free", "Up to 48 hours before"]], { checkout: "Book your session", option: { label: "Where", values: ["On location", "In the studio", "One of each"], chosen: 2 } }),
  legal: sale("Send a contract", "none", "$750", [["Pages", "Up to 20"], ["Call with a partner", "Included"]], { checkout: "Start your review" }),
  recruiting: monthly("Start the Team plan", "$79", "Cancel"),
  security: monthly("Start monitoring", "$299", "Cancel"),
  logistics: monthly("Start the Growth plan", "$59", "Cancel"),
  energy: sale("Reserve an installation", "place", "$500 today", [["7 kW home system", "$13,500"], ["Balance, after switch-on", "$13,000"]], { checkout: "Reserve your installation", pay: "Pay the $500 deposit" }),
  podcast: monthly("Become a member", "$5", "Cancel"),
  "saas-analytics": monthly("Start the Team plan", "$49", "Cancel"),
};

/** What happens next on a thank-you page, for the packs whose landing-page steps describe something else. */
export const AFTERWARDS: Record<string, [title: string, body: string][]> = {
  travel: [["Tell us about you", "Food, fitness and anyone you are travelling with. Two minutes, from the link in your email."], ["Pay the balance", "Due sixty days before you leave. We write to remind you."], ["Pack and go", "Your full trip guide arrives two weeks before departure."]],
  course: [["We read it", "A mentor reads every application. You hear back within three working days."], ["Take your place", "Pay online to confirm. The first two weeks are fully refundable."], ["Meet your cohort", "A short welcome call the evening before week 1."]],
};

const find = <T>(table: Record<string, T>, seed: string | undefined): T | undefined => {
  const pack = seed?.split("--")[1] ?? "";
  return Object.prototype.hasOwnProperty.call(table, pack) ? table[pack] : undefined;
};
export const dashboardOf = (seed: string | undefined) => find(DASHBOARDS, seed);
export const saleOf = (seed: string | undefined) => find(SALES, seed);
export const saleOfPack = (pack: string): PackSale | undefined => SALES[pack];
