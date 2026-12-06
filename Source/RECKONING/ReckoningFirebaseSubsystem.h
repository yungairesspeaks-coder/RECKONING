#pragma once

#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "ReckoningFirebaseSubsystem.generated.h"

DECLARE_DELEGATE_TwoParams(FReckoningFirebaseCallback, bool, const FString&);

/**
 * Firebase Authentication + Firestore REST client for the native UE5 game.
 * Configure the public Firebase Web API key and project ID in DefaultGame.ini.
 * Firebase security is enforced by Firebase Auth tokens and Firestore rules.
 */
UCLASS()
class RECKONING_API UReckoningFirebaseSubsystem : public UGameInstanceSubsystem
{
    GENERATED_BODY()

public:
    virtual void Initialize(FSubsystemCollectionBase& Collection) override;

    bool IsAuthenticated() const { return !IdToken.IsEmpty() && !UserId.IsEmpty(); }
    FString GetUserId() const { return UserId; }

    void CreateAccount(const FString& Email, const FString& Password, FReckoningFirebaseCallback Callback);
    void SignIn(const FString& Email, const FString& Password, FReckoningFirebaseCallback Callback);
    void SignOut();
    void SaveJsonSlot(const FString& Slot, const FString& JsonPayload, FReckoningFirebaseCallback Callback);
    void LoadJsonSlot(const FString& Slot, FReckoningFirebaseCallback Callback);

private:
    FString ApiKey;
    FString ProjectId;
    FString IdToken;
    FString UserId;

    void Authenticate(const FString& Endpoint, const FString& Email, const FString& Password, FReckoningFirebaseCallback Callback);
    bool IsValidSlot(const FString& Slot) const;
};
