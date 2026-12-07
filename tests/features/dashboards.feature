Feature: Dashboards and collections of the BI app
  As the treasurer of an allotment society
  I want the committee's questions in a collection of their own and the season's figures on one dashboard
  So that the committee finds them in one place

  Scenario: A collection holds the committee's question
    Given I am signed in to the BI app as its admin
    When I create the collection "Committee"
    And I ask the SQL question "select role, count(*) as members from members group by role order by role" of the database "Allotment Society"
    And I save the question as "Members by role" in the collection "Committee"
    Then the collection "Committee" should hold "Members by role"

  Scenario: A dashboard shows the season's harvest
    Given I am signed in to the BI app as its admin
    When I ask the SQL question "select crop, sum(kg) as total from harvests group by crop order by total desc" of the database "Allotment Society"
    And I save the question as "Season harvest"
    And I create the dashboard "Season overview"
    And I add the question "Season harvest" to the dashboard "Season overview"
    Then the dashboard "Season overview" should show the card "Season harvest" with "Potatoes"
    And the BI app should make no outside requests
