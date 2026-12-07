Feature: Signing in to the BI app, and its people
  As the treasurer of an allotment society
  I want to sign in and out safely, refuse a wrong password, and give a member an account of their own
  So that only the people I choose see the society's figures

  Scenario: The admin signs in and out
    Given I am signed in to the BI app as its admin
    Then the BI app's cookies should be safe for its scheme
    When I sign out of the BI app
    Then I should be signed out of the BI app
    And the BI app should make no outside requests

  Scenario: A wrong password is refused
    Then the BI app should refuse "admin@example.com" with a wrong password

  Scenario: A member gets an account and signs in
    Given I am signed in to the BI app as its admin
    And the BI app has a user "Cleo Park" with the e-mail "cleo.park@example.com"
    Then the BI app should list the user "Cleo Park"
    When I sign out of the BI app
    And I am signed in to the BI app as "cleo.park@example.com"
    Then the BI app's cookies should be safe for its scheme
    When I sign out of the BI app
    Then I should be signed out of the BI app
