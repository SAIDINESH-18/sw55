#!/usr/bin/env bash
# Smoke test for the SW55 backend. Run with the server already started
# (npm run dev in another terminal), or via `npm run smoke-test`.
#
# Checks: health, login (good + bad), signup validation edge cases,
# role-scoped complaint listing, complaint creation with a photo,
# AI suggestions, status update with email trigger, admin digest,
# and that emails.log actually received entries in dev mode.

set -e
BASE="http://localhost:4000"
PASS=0
FAIL=0

check() {
  local desc="$1"
  local condition="$2"
  if [ "$condition" = "true" ]; then
    echo "  OK   $desc"
    PASS=$((PASS+1))
  else
    echo "  FAIL $desc"
    FAIL=$((FAIL+1))
  fi
}

json_get() {
  # $1 = json string, $2 = key path via node
  node -e "const d=$1; console.log($2)" 2>/dev/null
}

echo "== Health check =="
HEALTH=$(curl -s "$BASE/api/health")
echo "$HEALTH"
check "health endpoint responds ok:true" "$(node -e "console.log(JSON.parse('$HEALTH').ok === true)")"

echo -e "\n== Login: valid admin =="
ADMIN_RES=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" -d '{"username":"admin","password":"admin123"}')
ADMIN_TOKEN=$(node -e "console.log(JSON.parse('$ADMIN_RES').token)")
check "admin login returned a token" "$([ -n "$ADMIN_TOKEN" ] && echo true || echo false)"

echo -e "\n== Login: wrong password rejected =="
BAD_RES=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" -d '{"username":"admin","password":"wrong"}')
check "wrong password returns 401" "$([ "$BAD_RES" = "401" ] && echo true || echo false)"

echo -e "\n== Signup: missing fields rejected =="
MISSING_RES=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE/api/auth/register-citizen" -H "Content-Type: application/json" -d '{"username":"nouser"}')
check "signup with missing fields returns 400" "$([ "$MISSING_RES" = "400" ] && echo true || echo false)"

echo -e "\n== Signup: invalid email rejected =="
BADEMAIL_RES=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE/api/auth/register-citizen" -H "Content-Type: application/json" -d '{"username":"testuser1","password":"pass1234","name":"Test User","email":"not-an-email"}')
check "signup with invalid email returns 400" "$([ "$BADEMAIL_RES" = "400" ] && echo true || echo false)"

echo -e "\n== Signup: valid citizen created =="
SIGNUP_TS=$(date +%s)
SIGNUP_RES=$(curl -s -X POST "$BASE/api/auth/register-citizen" -H "Content-Type: application/json" -d "{\"username\":\"smoketest_$SIGNUP_TS\",\"password\":\"pass1234\",\"name\":\"Smoke Test\",\"email\":\"smoketest_$SIGNUP_TS@example.com\"}")
CITIZEN_TOKEN=$(node -e "console.log(JSON.parse('$SIGNUP_RES').token)")
check "valid signup returned a token" "$([ -n "$CITIZEN_TOKEN" ] && echo true || echo false)"

echo -e "\n== Signup: duplicate username rejected =="
DUP_RES=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE/api/auth/register-citizen" -H "Content-Type: application/json" -d "{\"username\":\"smoketest_$SIGNUP_TS\",\"password\":\"pass1234\",\"name\":\"Dup\",\"email\":\"dup_$SIGNUP_TS@example.com\"}")
check "duplicate username returns 409" "$([ "$DUP_RES" = "409" ] && echo true || echo false)"

echo -e "\n== Login: officer =="
OFFICER_RES=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" -d '{"username":"officer_gajuwaka","password":"officer123"}')
OFFICER_TOKEN=$(node -e "console.log(JSON.parse('$OFFICER_RES').token)")
check "officer login returned a token" "$([ -n "$OFFICER_TOKEN" ] && echo true || echo false)"

echo -e "\n== Create complaint as new citizen (with photo) =="
echo "test image bytes" > /tmp/smoketest.jpg
CREATE_RES=$(curl -s -X POST "$BASE/api/complaints" \
  -H "Authorization: Bearer $CITIZEN_TOKEN" \
  -F "category=Road Cut / Restoration" \
  -F "agency=APEPDCL" \
  -F "description=Smoke test pothole, please ignore" \
  -F "ward=1 · Gajuwaka" \
  -F "locationText=Smoke Test Road" \
  -F "image=@/tmp/smoketest.jpg")
COMPLAINT_ID=$(node -e "console.log(JSON.parse('$CREATE_RES').id)")
check "complaint created with an id" "$([ -n "$COMPLAINT_ID" ] && echo true || echo false)"
check "complaint has beforeImageUrl" "$(node -e "console.log(!!JSON.parse('$CREATE_RES').beforeImageUrl)")"

echo -e "\n== New citizen can see their own complaint =="
LIST_RES=$(curl -s "$BASE/api/complaints" -H "Authorization: Bearer $CITIZEN_TOKEN")
check "citizen's own list includes the new complaint" "$(node -e "console.log(JSON.parse('$LIST_RES').some(c => c.id === $COMPLAINT_ID))")"

echo -e "\n== Officer (same ward) can see it too =="
OFFICER_LIST_RES=$(curl -s "$BASE/api/complaints" -H "Authorization: Bearer $OFFICER_TOKEN")
check "ward officer's list includes the new complaint" "$(node -e "console.log(JSON.parse('$OFFICER_LIST_RES').some(c => c.id === $COMPLAINT_ID))")"

echo -e "\n== Suggestions endpoint returns a checklist =="
SUGGEST_RES=$(curl -s "$BASE/api/complaints/$COMPLAINT_ID/suggestions" -H "Authorization: Bearer $OFFICER_TOKEN")
check "suggestions has a priority" "$(node -e "console.log(!!JSON.parse('$SUGGEST_RES').priority)")"
check "suggestions has a checklist array" "$(node -e "console.log(Array.isArray(JSON.parse('$SUGGEST_RES').checklist))")"

echo -e "\n== Officer resolves the ticket with an after-photo =="
RESOLVE_RES=$(curl -s -X PATCH "$BASE/api/complaints/$COMPLAINT_ID/status" \
  -H "Authorization: Bearer $OFFICER_TOKEN" \
  -F "status=resolved" \
  -F "resolutionNote=Patched during smoke test" \
  -F "image=@/tmp/smoketest.jpg")
check "status updated to resolved" "$(node -e "console.log(JSON.parse('$RESOLVE_RES').status === 'resolved')")"
check "afterImageUrl present after resolving" "$(node -e "console.log(!!JSON.parse('$RESOLVE_RES').afterImageUrl)")"

echo -e "\n== A citizen from another account cannot see this complaint =="
OTHER_SIGNUP=$(curl -s -X POST "$BASE/api/auth/register-citizen" -H "Content-Type: application/json" -d "{\"username\":\"other_$SIGNUP_TS\",\"password\":\"pass1234\",\"name\":\"Other Citizen\",\"email\":\"other_$SIGNUP_TS@example.com\"}")
OTHER_TOKEN=$(node -e "console.log(JSON.parse('$OTHER_SIGNUP').token)")
FORBIDDEN_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/api/complaints/$COMPLAINT_ID" -H "Authorization: Bearer $OTHER_TOKEN")
check "other citizen gets 403 on someone else's complaint" "$([ "$FORBIDDEN_CODE" = "403" ] && echo true || echo false)"

echo -e "\n== Admin overdue digest endpoint responds =="
DIGEST_RES=$(curl -s -X POST "$BASE/api/complaints/overdue-digest" -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" -d '{}')
check "overdue digest endpoint returned a response" "$(node -e "const d=JSON.parse('$DIGEST_RES'); console.log(typeof d.sent === 'boolean')")"

echo -e "\n== Officer can log a ticket directly (ward is force-corrected to their own) =="
OFFICER_CREATE=$(curl -s -X POST "$BASE/api/complaints" \
  -H "Authorization: Bearer $OFFICER_TOKEN" \
  -F "description=Officer-logged smoke test ticket" \
  -F "ward=7 · Malkapuram" \
  -F "locationText=Officer Test Road" \
  -F "agency=Airtel" \
  -F "lat=17.7" -F "lng=83.3" \
  -F "reporterName=Test Reporter" -F "reporterContact=9999999999")
check "officer-logged ticket forced into their own ward" "$(node -e "console.log(JSON.parse('$OFFICER_CREATE').ward === '1 · Gajuwaka')")"
check "officer-logged ticket status is 'assigned'" "$(node -e "console.log(JSON.parse('$OFFICER_CREATE').status === 'assigned')")"
check "officer-logged ticket captured GPS lat/lng" "$(node -e "const d=JSON.parse('$OFFICER_CREATE'); console.log(d.lat === 17.7 && d.lng === 83.3)")"

echo -e "\n== Admin can log a ticket for any ward =="
ADMIN_CREATE=$(curl -s -X POST "$BASE/api/complaints" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -F "description=Admin-logged smoke test ticket" \
  -F "ward=48 · Madhurawada" \
  -F "locationText=Admin Test Road" \
  -F "agency=GVMC UGD")
check "admin-logged ticket kept the requested ward" "$(node -e "console.log(JSON.parse('$ADMIN_CREATE').ward === '48 · Madhurawada')")"

echo -e "\n== Meta endpoint returns single road-cut category + ward officers =="
META_RES=$(curl -s "$BASE/api/complaints/meta" -H "Authorization: Bearer $ADMIN_TOKEN")
check "meta has exactly one category (road-cut only scope)" "$(node -e "console.log(JSON.parse('$META_RES').categories.length === 1)")"
check "meta includes wardOfficers map" "$(node -e "console.log(typeof JSON.parse('$META_RES').wardOfficers === 'object')")"

echo -e "\n== Location autocomplete returns suggestions =="
LOC_RES=$(curl -s "$BASE/api/complaints/locations?ward=1%20%C2%B7%20Gajuwaka" -H "Authorization: Bearer $ADMIN_TOKEN")
check "location suggestions is an array" "$(node -e "console.log(Array.isArray(JSON.parse('$LOC_RES')))")"

echo -e "\n== Admin creates a new officer account =="
NEWOFF_RES=$(curl -s -X POST "$BASE/api/admin/users" -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d "{\"name\":\"Smoke Officer\",\"username\":\"smoke_officer_$SIGNUP_TS\",\"password\":\"pass1234\",\"email\":\"smoke.officer.$SIGNUP_TS@gvmc.gov.in\",\"role\":\"officer\",\"ward\":\"7 · Malkapuram\"}")
check "admin-created officer account has correct role" "$(node -e "console.log(JSON.parse('$NEWOFF_RES').role === 'officer')")"

echo -e "\n== Admin creating an officer WITHOUT a ward is rejected =="
BADOFF_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE/api/admin/users" -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d "{\"name\":\"Bad Officer\",\"username\":\"bad_officer_$SIGNUP_TS\",\"password\":\"pass1234\",\"email\":\"bad.$SIGNUP_TS@gvmc.gov.in\",\"role\":\"officer\"}")
check "officer without ward returns 400" "$([ "$BADOFF_CODE" = "400" ] && echo true || echo false)"

echo -e "\n== Citizen is forbidden from admin user-management endpoint =="
FORBIDDEN_ADMIN_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/api/admin/users" -H "Authorization: Bearer $CITIZEN_TOKEN")
check "citizen gets 403 on admin users list" "$([ "$FORBIDDEN_ADMIN_CODE" = "403" ] && echo true || echo false)"

echo -e "\n== Meta includes agencies list =="
check "meta includes agencies array" "$(node -e "console.log(Array.isArray(JSON.parse('$META_RES').agencies))")"

echo -e "\n== Admin adds a new ward, it shows up in meta =="
WARD_NAME="99 · Smoke Test Ward $SIGNUP_TS"
curl -s -X POST "$BASE/api/admin/wards" -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" -d "{\"name\":\"$WARD_NAME\"}" > /dev/null
META_RES2=$(curl -s "$BASE/api/complaints/meta" -H "Authorization: Bearer $ADMIN_TOKEN")
check "new ward appears in meta" "$(node -e "console.log(JSON.parse('$META_RES2').wards.includes('$WARD_NAME'))")"

echo -e "\n== Duplicate ward name rejected =="
DUP_WARD_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE/api/admin/wards" -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" -d "{\"name\":\"$WARD_NAME\"}")
check "duplicate ward returns 409" "$([ "$DUP_WARD_CODE" = "409" ] && echo true || echo false)"

echo -e "\n== Citizen files a complaint with a valid agency =="
AGENCY_CREATE=$(curl -s -X POST "$BASE/api/complaints" -H "Authorization: Bearer $CITIZEN_TOKEN" \
  -F "description=Agency field smoke test" -F "ward=1 · Gajuwaka" -F "locationText=Agency Test Rd" -F "agency=BSNL")
check "complaint stored the agency" "$(node -e "console.log(JSON.parse('$AGENCY_CREATE').agency === 'BSNL')")"

echo -e "\n== agency=Other without agencyOther is rejected =="
OTHER_MISSING_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE/api/complaints" -H "Authorization: Bearer $CITIZEN_TOKEN" \
  -F "description=test" -F "ward=1 · Gajuwaka" -F "locationText=test" -F "agency=Other")
check "agency=Other without agencyOther returns 400" "$([ "$OTHER_MISSING_CODE" = "400" ] && echo true || echo false)"

echo -e "\n== agency=Other with agencyOther text is accepted =="
OTHER_OK=$(curl -s -X POST "$BASE/api/complaints" -H "Authorization: Bearer $CITIZEN_TOKEN" \
  -F "description=test" -F "ward=1 · Gajuwaka" -F "locationText=test2" -F "agency=Other" -F "agencyOther=Local Cable Co")
check "agency=Other stores the free-text name" "$(node -e "console.log(JSON.parse('$OTHER_OK').agencyOther === 'Local Cable Co')")"

echo -e "\n== Admin reassigns an officer's ward =="
REASSIGN_RES=$(curl -s -X PATCH "$BASE/api/admin/users/3/ward" -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" -d "{\"ward\":\"$WARD_NAME\"}")
check "officer ward reassignment took effect" "$(node -e "console.log(JSON.parse('$REASSIGN_RES').ward === '$WARD_NAME')")"

echo -e "\n== Reassigning a citizen's \"ward\" (not an officer) is rejected =="
BAD_REASSIGN_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X PATCH "$BASE/api/admin/users/5/ward" -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" -d "{\"ward\":\"$WARD_NAME\"}")
check "reassigning a non-officer's ward returns 400" "$([ "$BAD_REASSIGN_CODE" = "400" ] && echo true || echo false)"

echo -e "\n== Photo review requires both photos =="
PHOTO_REVIEW_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/api/complaints/2/photo-review" -H "Authorization: Bearer $ADMIN_TOKEN")
check "photo-review without both photos returns 400" "$([ "$PHOTO_REVIEW_CODE" = "400" ] && echo true || echo false)"

echo -e "\n== Email dev-log check =="
if [ -f "$(dirname "$0")/../emails.log" ]; then
  check "emails.log received entries during this run" "$(grep -q "Smoke Test Road\|smoketest" "$(dirname "$0")/../emails.log" 2>/dev/null && echo true || echo false)"
else
  echo "  (emails.log not found — SMTP may be configured for real sending, which is fine)"
fi

echo -e "\n=================================="
echo "Passed: $PASS   Failed: $FAIL"
echo "=================================="
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
