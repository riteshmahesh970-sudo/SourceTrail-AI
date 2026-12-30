#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"/..
export TZ="${ST_TEST_TZ:-Asia/Kolkata}"
mkdir -p dist/schedule-tests
if [[ -z "${JSON_JAR:-}" ]]; then
  JSON_JAR=dist/json.jar
  curl --fail --silent --show-error --retry 3 --output "$JSON_JAR" https://repo.maven.apache.org/maven2/org/json/json/20240303/json-20240303.jar
fi
echo "3cf6cd6892e32e2b4c1c39e0f52f5248a2f5b37646fdfbb79a66b46b618414ed  $JSON_JAR" | sha256sum --check -
tests=(android/src/ai/sourcetrail/v8/{Schedule,PaymentReply}.java android/tests/ScheduleTest.java)
if [[ -n "${ECJ_JAR:-}" ]]; then
  java -jar "$ECJ_JAR" -encoding UTF-8 -proc:none -source 1.8 -target 1.8 -bootclasspath "$ANDROID_JAR" -d dist/schedule-tests "${tests[@]}"
else
  javac -encoding UTF-8 -cp "$JSON_JAR" -d dist/schedule-tests "${tests[@]}"
fi
java -classpath "dist/schedule-tests:$JSON_JAR" ai.sourcetrail.v8.ScheduleTest
bash android/build.sh
