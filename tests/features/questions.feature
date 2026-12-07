Feature: Asking the BI app questions
  As the treasurer of an allotment society
  I want to ask the harvest records questions, in SQL or by picking a table, and keep the answers
  So that the committee sees the season's figures without asking me each time

  Scenario: A SQL question, saved and opened again
    Given I am signed in to the BI app as its admin
    When I ask the SQL question "select crop, sum(kg) as total from harvests group by crop order by total desc" of the database "Allotment Society"
    Then the result should show 5 rows
    And the result should include "Potatoes"
    And the result should include "133.5"
    When I save the question as "Harvest by crop"
    And I open the question "Harvest by crop"
    Then the result should include "Squash"
    And the BI app should make no outside requests

  Scenario: Counting rows without SQL
    Given I am signed in to the BI app as its admin
    When I count the rows of the table "Harvests" of the database "Allotment Society"
    Then the result should include "10"
    When I count the rows of the table "Harvests" of the database "Allotment Society" by "Crop"
    Then the result should show 5 rows
    And the result should include "Onions"
