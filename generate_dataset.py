from pathlib import Path
import random
import pandas as pd

# TicketSense synthetic dataset generator
# The scenario descriptions and label rules are authored for this project.

SEED = 42
TICKETS_PER_SCENARIO = 30
OUTPUT_FILE = Path("dataset/tickets_synthetic.csv")

rng = random.Random(SEED)

# The same writing patterns are used across all three classes so that a
# sentence structure alone does not identify the category.
TEMPLATES = [
    (
        "direct_problem",
        "I'm having trouble with {subject}: {problem}. "
        "I've already taken steps such as {attempt}, but the issue continues.",
    ),
    (
        "help_request",
        "Could someone help me with this? {problem_cap}. {impact_cap}",
    ),
    (
        "unexpected_behaviour",
        "I noticed a problem with {subject}: {problem}. {attempt_sentence}",
    ),
    (
        "failed_action",
        "I tried to {action}, but {problem}. {impact_cap}",
    ),
    (
        "recent_change",
        "I first noticed the issue {trigger}. {problem_cap}. {impact_cap}",
    ),
    (
        "support_request",
        "Please investigate the issue with {subject}. {problem_cap}. {attempt_sentence}",
    ),
]

SCENARIOS = {
    "Account Access": [
        {
            "id": "password_reset",
            "subject": "the password reset process",
            "problems": [
                "the password reset email never arrives",
                "the reset link expires before I can choose a new password",
                "the reset page says my recovery request is invalid",
            ],
            "attempts": ["checking the spam folder", "requesting a fresh reset link", "trying the process in another browser"],
            "actions": ["reset my password", "request a new reset link", "complete the password recovery steps"],
            "impacts": ["I still cannot sign in to my account.", "I am locked out of the workspace.", "I cannot get to the information I need."],
            "triggers": ["after requesting a password change", "yesterday"],
        },
        {
            "id": "sign_in",
            "subject": "signing in to my account",
            "problems": [
                "my correct password is being rejected",
                "the page sends me back to the sign-in form",
                "the sign-in request ends with an authentication error",
            ],
            "attempts": ["checking that my email address is correct", "trying a different browser", "restarting the browser"],
            "actions": ["sign in with my registered email", "open my account dashboard", "access my workspace"],
            "impacts": ["I cannot reach my account dashboard.", "I am unable to use the service.", "I cannot continue with my work."],
            "triggers": ["this morning", "after my last successful sign-in"],
        },
        {
            "id": "account_lockout",
            "subject": "my locked account",
            "problems": [
                "my account was locked after several unsuccessful sign-in attempts",
                "the sign-in page says my account is temporarily disabled",
                "I am told to contact an administrator before I can sign in again",
            ],
            "attempts": ["waiting for the lockout period to end", "checking the account recovery instructions", "contacting our account administrator"],
            "actions": ["sign in again", "unlock my account", "access the team workspace"],
            "impacts": ["I cannot access any of my saved work.", "I am still unable to use my account.", "I need access restored to continue working."],
            "triggers": ["after my account was locked", "following several failed sign-in attempts"],
        },
        {
            "id": "two_factor",
            "subject": "two-factor authentication",
            "problems": [
                "the verification code never arrives on my phone",
                "the authentication app generates codes that are rejected",
                "the backup code is reported as invalid",
            ],
            "attempts": ["requesting another verification code", "checking the time settings on my phone", "trying one of my backup codes"],
            "actions": ["complete the two-factor verification step", "verify my identity", "sign in using my authentication code"],
            "impacts": ["I cannot complete the sign-in process.", "I am stuck at the verification screen.", "I cannot access my account without this check."],
            "triggers": ["after changing my phone", "after enabling two-factor authentication"],
        },
        {
            "id": "email_verification",
            "subject": "email verification",
            "problems": [
                "the verification message is not reaching my registered email address",
                "the verification link says it has already expired",
                "the page does not recognise the code sent to my email",
            ],
            "attempts": ["checking my junk mail folder", "requesting a new verification message", "opening the link on another device"],
            "actions": ["verify my email address", "complete the account registration", "confirm my registered email"],
            "impacts": ["I cannot finish setting up my account.", "I cannot proceed to the sign-in page.", "my account remains unverified."],
            "triggers": ["while setting up my account", "after requesting a new verification link"],
        },
        {
            "id": "session_expiry",
            "subject": "my sign-in session",
            "problems": [
                "the session expires immediately after I sign in",
                "I am returned to the login page whenever I open a protected page",
                "the service asks me to authenticate again every few seconds",
            ],
            "attempts": ["clearing the browser cookies", "signing in again", "trying a private browsing window"],
            "actions": ["open a page after signing in", "keep my account session active", "access the dashboard"],
            "impacts": ["I cannot stay signed in long enough to work.", "I keep losing access to the account.", "I have to repeat the sign-in process each time."],
            "triggers": ["after the latest sign-in", "after the browser was updated"],
        },
        {
            "id": "account_recovery",
            "subject": "the account recovery process",
            "problems": [
                "the recovery email is being sent to an address I can no longer access",
                "the recovery form cannot match my verification details",
                "the recovery page keeps returning an error after I submit my information",
            ],
            "attempts": ["following the recovery instructions", "submitting the form again", "checking the details saved in my profile"],
            "actions": ["recover my account", "confirm my identity", "regain access using the recovery form"],
            "impacts": ["I have no way to get back into the account.", "I cannot complete account recovery.", "I remain locked out of the service."],
            "triggers": ["when I tried to recover my account", "after losing access to my registered email"],
        },
        {
            "id": "single_sign_on",
            "subject": "single sign-on",
            "problems": [
                "the identity provider rejects my sign-in even though my organisation account is active",
                "the single sign-on page returns an authentication error",
                "I am redirected between the identity provider and the service without being signed in",
            ],
            "attempts": ["checking with our IT administrator", "signing in to the identity provider again", "trying the organisation's sign-in link"],
            "actions": ["sign in through our organisation", "access the service using single sign-on", "complete the organisation sign-in"],
            "impacts": ["I cannot access the service through my organisation account.", "the sign-in process never completes.", "I cannot reach the workspace I need."],
            "triggers": ["when using my organisation's sign-in", "after our identity provider was updated"],
        },
        {
            "id": "compromised_account",
            "subject": "my account security",
            "problems": [
                "I received a sign-in alert for a device I do not recognise",
                "my password appears to have been changed without my permission",
                "the account shows activity from an unfamiliar location and I can no longer sign in",
            ],
            "attempts": ["using the account recovery page", "checking the security notification", "trying to change my password"],
            "actions": ["secure my account", "change my account password", "regain control of the account"],
            "impacts": ["I am concerned that someone else may have access.", "I need help securing the account and restoring my access.", "I cannot confirm that the account is safe."],
            "triggers": ["after receiving an unfamiliar sign-in alert", "when I checked my recent account activity"],
        },
        {
            "id": "access_permission",
            "subject": "access to my team workspace",
            "problems": [
                "the service says I do not have permission to open a workspace I was previously allowed to use",
                "my account no longer has access to the project area assigned to me",
                "the access page reports that my user account is not authorised",
            ],
            "attempts": ["signing out and signing in again", "checking with the workspace owner", "opening the invitation link again"],
            "actions": ["open my assigned workspace", "access the project area", "use the team resources"],
            "impacts": ["I cannot reach the workspace needed for my role.", "I am blocked from the team resources.", "I need my account access restored."],
            "triggers": ["after the workspace permissions were updated", "since joining the project team"],
        },
    ],
    "Billing": [
        {
            "id": "duplicate_charge", "subject": "a duplicate subscription charge",
            "problems": ["the same subscription payment appears twice on my card", "I was charged twice for one renewal", "two identical transactions were taken for the same invoice"],
            "attempts": ["checking my bank statement", "reviewing the payment history", "comparing both transaction references"],
            "actions": ["review the duplicate payment", "check why two payments were taken", "request a reversal of the extra charge"],
            "impacts": ["I would like the extra payment refunded.", "the duplicate charge has reduced my available balance.", "I need to know which transaction will be reversed."],
            "triggers": ["after this month's renewal", "when I checked my latest card statement"],
        },
        {
            "id": "incorrect_amount", "subject": "the amount charged to my card",
            "problems": ["the amount charged is higher than the price shown at checkout", "my card was charged more than the agreed subscription price", "the payment total does not match the amount on my order confirmation"],
            "attempts": ["checking the order confirmation", "comparing the charge with the quoted price", "reviewing the invoice"],
            "actions": ["understand the extra charge", "have the payment amount corrected", "check the price applied to my order"],
            "impacts": ["I need an explanation for the difference.", "the amount taken from my account is incorrect.", "please confirm the correct amount due."],
            "triggers": ["after my latest purchase", "when the payment notification arrived"],
        },
        {
            "id": "refund_delay", "subject": "a pending refund",
            "problems": ["the refund has not appeared on my original payment method", "I received confirmation of the refund but the money has not arrived", "the refund status has not changed for several days"],
            "attempts": ["checking with my bank", "reviewing the refund confirmation", "checking the transaction history"],
            "actions": ["check the status of my refund", "find out when the money will be returned", "confirm that the refund was processed"],
            "impacts": ["I would appreciate an update on when the money will arrive.", "I cannot see the refunded amount in my account.", "please confirm whether any further action is needed."],
            "triggers": ["after my order was cancelled", "since the refund was approved"],
        },
        {
            "id": "invoice_error", "subject": "my latest invoice",
            "problems": ["the invoice total does not match the agreed quote", "the invoice lists a service that we did not purchase", "the invoice contains an incorrect billing period"],
            "attempts": ["comparing it with the original quote", "checking the previous invoice", "reviewing the listed line items"],
            "actions": ["have the invoice corrected", "check the charges on the invoice", "receive an updated invoice"],
            "impacts": ["I cannot approve the invoice in its current form.", "our finance team needs the corrected document.", "please clarify the difference before payment is due."],
            "triggers": ["when the latest invoice arrived", "while preparing this month's accounts"],
        },
        {
            "id": "renewal", "subject": "my subscription renewal",
            "problems": ["the renewal date shown in the account is incorrect", "the plan renewed earlier than I expected", "the renewal amount differs from the price displayed for my plan"],
            "attempts": ["checking the subscription settings", "reviewing the renewal email", "looking at the previous billing cycle"],
            "actions": ["check the next renewal date", "understand the renewal amount", "review the subscription billing schedule"],
            "impacts": ["I need to know when the next payment will be taken.", "please clarify which renewal price applies.", "I want to avoid an unexpected charge."],
            "triggers": ["when I reviewed my subscription", "after receiving the renewal reminder"],
        },
        {
            "id": "payment_status", "subject": "the status of my payment",
            "problems": ["the payment is marked as failed even though the money left my bank", "the checkout page timed out but my card was still charged", "the payment confirmation has not arrived"],
            "attempts": ["checking with my bank", "reviewing the transaction reference", "checking my email for a receipt"],
            "actions": ["confirm whether the payment was received", "check the payment status", "avoid paying the same amount twice"],
            "impacts": ["I do not want to submit another payment until this is clear.", "the order still appears unpaid.", "please confirm whether the transaction went through."],
            "triggers": ["after completing checkout", "when the payment page timed out"],
        },
        {
            "id": "payment_method", "subject": "my saved payment method",
            "problems": ["the page will not save my replacement card", "my valid card is repeatedly rejected for subscription payments", "the payment method keeps reverting to an expired card"],
            "attempts": ["entering the card details again", "checking the card expiry date", "trying another supported browser"],
            "actions": ["update the card used for billing", "save a replacement payment method", "pay using my current card"],
            "impacts": ["I cannot update the payment details for my plan.", "I am concerned that the next renewal will fail.", "please help me update the billing method."],
            "triggers": ["when I tried to replace my expired card", "before the next subscription renewal"],
        },
        {
            "id": "tax_charge", "subject": "the tax on my invoice",
            "problems": ["the tax amount is different from the rate that should apply", "tax has been added even though the invoice details show an exemption", "the invoice does not show the tax registration details we provided"],
            "attempts": ["checking the billing address", "reviewing the tax details on our account", "comparing the invoice with the previous period"],
            "actions": ["check the tax calculation", "correct the tax details on the invoice", "review the tax applied to this purchase"],
            "impacts": ["our accounts team needs the tax breakdown clarified.", "the invoice may need to be corrected before payment.", "please explain how this amount was calculated."],
            "triggers": ["when I downloaded the latest invoice", "after updating our tax information"],
        },
        {
            "id": "seat_billing", "subject": "the number of billed user seats",
            "problems": ["we are being charged for more seats than our team uses", "the invoice includes users who were removed last month", "the billed seat count does not match the active users"],
            "attempts": ["checking the team member list", "comparing the invoice with our current seats", "reviewing the account changes"],
            "actions": ["correct the number of billed seats", "review the user count on the invoice", "check why removed users are still billed"],
            "impacts": ["we need the subscription total corrected.", "our finance team cannot approve the current amount.", "please confirm the correct seat count for billing."],
            "triggers": ["when our latest invoice arrived", "after we removed several team members"],
        },
        {
            "id": "billing_address", "subject": "the billing address on my account",
            "problems": ["the updated billing address is not being saved", "the invoice still uses our previous billing address", "the billing page rejects the postal code for our new address"],
            "attempts": ["entering the address again", "checking the postal code format", "saving the changes from another browser"],
            "actions": ["update the billing address", "correct the address on future invoices", "save our company's new billing details"],
            "impacts": ["future invoices may contain the wrong company details.", "I need the address corrected for our records.", "please help update the billing information."],
            "triggers": ["after our company moved offices", "when I tried to update the invoice details"],
        },
    ],
    "Technical Support": [
        {
            "id": "app_crash", "subject": "the desktop application",
            "problems": ["the application closes whenever I open a project", "the window freezes after I switch between tabs", "the application displays a blank screen during startup"],
            "attempts": ["restarting the application", "reinstalling the latest version", "restarting my computer"],
            "actions": ["open an existing project", "switch between application tabs", "start the desktop application"],
            "impacts": ["I cannot use the application reliably.", "this interrupts my normal work.", "I have to reopen the application several times."],
            "triggers": ["after installing the latest update", "since restarting my computer"],
        },
        {
            "id": "file_upload", "subject": "the file upload process",
            "problems": ["the upload stops before the file is complete", "large files fail with a server error", "the progress indicator remains stuck even though the upload has started"],
            "attempts": ["trying a smaller file", "checking my internet connection", "using another browser"],
            "actions": ["upload a document", "send a large file to the workspace", "attach a file to a project"],
            "impacts": ["I cannot share the document with my team.", "the file is not available in the project.", "the upload needs to finish before I can continue."],
            "triggers": ["when uploading files larger than usual", "since the latest application update"],
        },
        {
            "id": "search_filter", "subject": "the search and filtering tools",
            "problems": ["the search results do not change when I apply a filter", "selected filters disappear when I open another page", "the search returns an error for terms that worked yesterday"],
            "attempts": ["clearing and reapplying the filters", "refreshing the page", "trying a different search term"],
            "actions": ["filter the project list", "search for an existing record", "narrow the results by date"],
            "impacts": ["I cannot find the records I need.", "the search results are not reliable.", "this makes it difficult to locate project information."],
            "triggers": ["after the latest update", "when I use the advanced search"],
        },
        {
            "id": "calendar_sync", "subject": "the calendar integration",
            "problems": ["events are no longer syncing between the two services", "new calendar entries do not appear in the application", "changes made in the application are not reflected in the connected calendar"],
            "attempts": ["reconnecting the calendar", "checking the integration permissions", "refreshing the connected account"],
            "actions": ["sync events with the connected calendar", "view the latest calendar entries", "update an event from the application"],
            "impacts": ["my schedule is missing recent changes.", "the two calendars contain different information.", "I cannot rely on the integration to keep events up to date."],
            "triggers": ["after reconnecting the integration", "after the calendar service was updated"],
        },
        {
            "id": "slow_performance", "subject": "the application performance",
            "problems": ["pages take a long time to load", "the dashboard becomes unresponsive when many records are displayed", "moving between sections causes long delays"],
            "attempts": ["restarting the browser", "closing other tabs", "testing the application on another network"],
            "actions": ["open the reporting dashboard", "move between application sections", "load a page containing many records"],
            "impacts": ["routine tasks are taking much longer than usual.", "the delays interrupt my workflow.", "the application is difficult to use at the moment."],
            "triggers": ["during the last few days", "when several team members are using the application"],
        },
        {
            "id": "save_error", "subject": "the record save function",
            "problems": ["the save button stops responding after I edit a record", "my changes disappear when I reopen the page", "the application reports an error instead of saving my changes"],
            "attempts": ["saving the record again", "refreshing the page", "editing a different record to compare the behaviour"],
            "actions": ["save an edited record", "update a project description", "save changes to an existing entry"],
            "impacts": ["my latest changes are not being retained.", "I am worried about losing work.", "I cannot finish updating the record."],
            "triggers": ["after editing an existing record", "since the last release"],
        },
        {
            "id": "notifications", "subject": "application notifications",
            "problems": ["new notifications do not appear until I refresh the page", "the notification badge remains visible after I have read every message", "notification sounds do not play when a new message arrives"],
            "attempts": ["checking the notification settings", "refreshing the application", "restarting the browser"],
            "actions": ["view new notifications", "clear the notification badge", "receive alerts for new messages"],
            "impacts": ["I may miss updates from the team.", "the notification status is confusing.", "I cannot tell when a new message arrives."],
            "triggers": ["after opening the application", "after changing my notification preferences"],
        },
        {
            "id": "export_error", "subject": "the data export function",
            "problems": ["the export process stops before creating the file", "the downloaded report is missing several columns", "the export remains in a loading state and never completes"],
            "attempts": ["running the export again", "selecting a smaller date range", "trying a different file format"],
            "actions": ["export the monthly report", "download the selected records", "create a spreadsheet from the report"],
            "impacts": ["I cannot share the complete report with my team.", "the downloaded file is not usable.", "I need the export to complete for my review."],
            "triggers": ["when exporting a large report", "after selecting a custom date range"],
        },
        {
            "id": "display_layout", "subject": "the application layout",
            "problems": ["some buttons overlap when the browser window is narrow", "parts of the page are cut off on my screen", "text and controls move out of alignment when I resize the window"],
            "attempts": ["zooming back to the default browser size", "trying another browser window size", "checking the page on another monitor"],
            "actions": ["use the application in a smaller browser window", "open the page on my laptop", "resize the application window"],
            "impacts": ["some controls are difficult to use.", "I cannot see all the information on the page.", "the layout makes the application difficult to navigate."],
            "triggers": ["when I resize the browser window", "on my laptop display"],
        },
        {
            "id": "dashboard_error", "subject": "the reporting dashboard",
            "problems": ["the dashboard shows a server error instead of the charts", "the report panel stays blank even though data is available", "the activity page fails to load and displays an error message"],
            "attempts": ["refreshing the dashboard", "checking another report", "signing out and opening the page again"],
            "actions": ["open the reporting dashboard", "view the activity report", "load the charts for this project"],
            "impacts": ["I cannot review the information I need.", "the report is unavailable to our team.", "this is preventing me from completing the analysis."],
            "triggers": ["when I open the reports section", "since the most recent deployment"],
        },
    ],
}


def build_message(scenario, template_id, template):
    problem = rng.choice(scenario["problems"])
    attempt = rng.choice(scenario["attempts"])
    impact = rng.choice(scenario["impacts"])
    action = rng.choice(scenario["actions"])
    trigger = rng.choice(scenario["triggers"])

    return template.format(
        subject=scenario["subject"],
        subject_cap=scenario["subject"].capitalize(),
        problem=problem,
        problem_cap=problem[0].upper() + problem[1:],
        attempt=attempt,
        attempt_sentence=f"I've already taken steps such as {attempt}.",
        impact=impact,
        impact_cap=impact[0].upper() + impact[1:],
        action=action,
        trigger=trigger,
    )


def generate_dataset():
    records = []
    seen = set()

    for category, scenarios in SCENARIOS.items():
        for scenario in scenarios:
            # Cycle through the shared structures, with five variations
            # per structure for each scenario.
            scenario_records = []
            tries = 0
            while len(scenario_records) < TICKETS_PER_SCENARIO:
                template_index = len(scenario_records) % len(TEMPLATES)
                template_id, template = TEMPLATES[template_index]
                message = " ".join(build_message(scenario, template_id, template).split())
                key = message.casefold()
                tries += 1
                if key in seen:
                    if tries > 5000:
                        raise RuntimeError(f"Could not create unique messages for {scenario['id']}")
                    continue
                seen.add(key)
                scenario_records.append({
                    "text": message,
                    "category": category,
                    "scenario_id": scenario["id"],
                    "pattern_family": template_id,
                })

            records.extend(scenario_records)

    df = pd.DataFrame(records).sample(frac=1, random_state=SEED).reset_index(drop=True)
    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUTPUT_FILE, index=False)

    print("DATASET GENERATED")
    print("-----------------")
    print("Shape:", df.shape)
    print("\nCategory distribution:\n", df["category"].value_counts().to_string())
    print("\nScenario count by category:\n", df.groupby("category")["scenario_id"].nunique().to_string())
    print("\nPattern families by category:\n", df.groupby("category")["pattern_family"].nunique().to_string())
    print("\nDuplicate messages:", df["text"].duplicated().sum())
    print("Missing values:", int(df.isna().sum().sum()))
    print("\nSaved to:", OUTPUT_FILE)
    print("NOTE: This is programmatically generated synthetic data; it requires qualitative review and does not establish real-world performance.")


if __name__ == "__main__":
    generate_dataset()
