@must-fail
Feature: Assertions that must fail on the demo app
  Each scenario asserts something that is not true of the demo app: its last step must fail with the message its
  description announces, and a hint. tests/check-must-fail.js runs them; what a scenario makes is removed at its end.

  Scenario: No session before signing in
    Fails with: The BI app has set no session cookie.
    Given I am on "/auth/login"
    Then the BI app's cookies should be safe for its scheme

  Scenario: Still signed in
    Fails with: The BI app still has a signed-in browser
    Given I am signed in to the BI app as its admin
    Then I should be signed out of the BI app

  Scenario: A user the scenario did not make
    Fails with: The scenario has made no user "nobody@example.com", so its password is not known.
    Given I am signed in to the BI app as "nobody@example.com"

  Scenario: A user nobody made
    Fails with: The BI app does not list the user "Nobody Here"
    Given I am signed in to the BI app as its admin
    Then the BI app should list the user "Nobody Here"

  Scenario: Another row count
    Fails with: The result shows 5 rows, not 500
    Given I am signed in to the BI app as its admin
    When I ask the SQL question "select crop, sum(kg) as total from harvests group by crop" of the database "Allotment Society"
    Then the result should show 500 rows

  Scenario: A crop nobody grew
    Fails with: The result does not include "A crop nobody grew"
    Given I am signed in to the BI app as its admin
    When I ask the SQL question "select crop, sum(kg) as total from harvests group by crop" of the database "Allotment Society"
    Then the result should include "A crop nobody grew"

  Scenario: A card nobody added
    Fails with: The dashboard "Empty board" shows no card "A question nobody asked"
    Given I am signed in to the BI app as its admin
    When I create the dashboard "Empty board"
    Then the dashboard "Empty board" should show the card "A question nobody asked"

  Scenario: An empty collection
    Fails with: The collection "Empty shelf" does not hold "A question nobody saved"
    Given I am signed in to the BI app as its admin
    When I create the collection "Empty shelf"
    Then the collection "Empty shelf" should hold "A question nobody saved"

  Scenario: An outside request
    Fails with: The browser asked for an address outside the BI app
    Given the URL "http://outside.invalid/**" returns status 200 with body "made up"
    And I am on "http://outside.invalid/page"
    Then the BI app should make no outside requests

  @wrong-password
  Scenario: The admin's password file holds a wrong one
    Fails with: The BI app did not sign "admin@example.com" in
    Given I am signed in to the BI app as its admin

  @unreachable
  Scenario: Nothing answers at the launch URL
    Fails with: The BI app did not answer at http://127.0.0.1:9
    Given I am signed in to the BI app as its admin
